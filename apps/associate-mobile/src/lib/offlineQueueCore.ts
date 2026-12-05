export interface QueuedMutation {
  id: string;
  label: string;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT';
  body: unknown;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface FlushResult {
  syncedCount: number;
  remainingCount: number;
  droppedErrors: Array<{ id: string; label: string; error: string }>;
}

const STORAGE_KEY = 'carebridge_associate_offline_queue_v1';

export class OfflineMutationQueue {
  private items: QueuedMutation[] = [];
  private loaded = false;
  private listeners = new Set<(items: QueuedMutation[]) => void>();

  constructor(private readonly storage: QueueStorage) {}

  subscribe(listener: (items: QueuedMutation[]) => void): () => void {
    this.listeners.add(listener);
    listener([...this.items]);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const snapshot = [...this.items];
    for (const l of this.listeners) {
      l(snapshot);
    }
  }

  async load(): Promise<QueuedMutation[]> {
    if (this.loaded) return [...this.items];
    const raw = await this.storage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as QueuedMutation[];
        this.items = Array.isArray(parsed) ? parsed : [];
      } catch {
        this.items = [];
      }
    }
    this.loaded = true;
    this.notify();
    return [...this.items];
  }

  private async persist(): Promise<void> {
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    this.notify();
  }

  async enqueue(input: Omit<QueuedMutation, 'id' | 'createdAt' | 'retryCount'>): Promise<QueuedMutation> {
    await this.load();
    const item: QueuedMutation = {
      id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      ...input,
    };
    this.items.push(item);
    await this.persist();
    return item;
  }

  getPendingCount(): number {
    return this.items.length;
  }

  getPendingItems(): QueuedMutation[] {
    return [...this.items];
  }

  /**
   * Replays queued mutations in FIFO order. Stops immediately if a transient
   * network error occurs so ordering is preserved when connectivity returns.
   */
  async flush(
    executor: (item: QueuedMutation) => Promise<void>,
    isTransientNetworkError: (err: unknown) => boolean
  ): Promise<FlushResult> {
    await this.load();
    let syncedCount = 0;
    const droppedErrors: Array<{ id: string; label: string; error: string }> = [];

    while (this.items.length > 0) {
      const head = this.items[0]!;
      try {
        await executor(head);
        this.items.shift();
        syncedCount += 1;
        await this.persist();
      } catch (err) {
        if (isTransientNetworkError(err)) {
          head.retryCount += 1;
          head.lastError = err instanceof Error ? err.message : 'Offline / network error';
          await this.persist();
          break;
        }
        // Deterministic client/server conflict (400/409/422): drop & report
        this.items.shift();
        droppedErrors.push({
          id: head.id,
          label: head.label,
          error: err instanceof Error ? err.message : 'Rejected by server',
        });
        await this.persist();
      }
    }

    return {
      syncedCount,
      remainingCount: this.items.length,
      droppedErrors,
    };
  }
}
