import AsyncStorage from '@react-native-async-storage/async-storage';
import { AssociateApiError, associateFetch } from './api';
import { OfflineMutationQueue } from './offlineQueueCore';

export const offlineQueue = new OfflineMutationQueue({
  getItem: (k) => AsyncStorage.getItem(k),
  setItem: (k, v) => AsyncStorage.setItem(k, v),
});

export function isLikelyNetworkError(err: unknown): boolean {
  if (err instanceof AssociateApiError) return false;
  return err instanceof TypeError || err instanceof Error;
}

/**
 * Executes a visit mutation immediately when online; if a network error occurs,
 * persists it in the FIFO AsyncStorage queue so it syncs when connectivity resumes.
 */
export async function executeOrQueueVisitMutation<T>(params: {
  label: string;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT';
  body: unknown;
}): Promise<{ queued: boolean; data?: T }> {
  try {
    const data = await associateFetch<T>(params.path, {
      method: params.method,
      body: params.body,
    });
    return { queued: false, data };
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      await offlineQueue.enqueue(params);
      return { queued: true };
    }
    throw err;
  }
}

export async function flushOfflineMutations() {
  return offlineQueue.flush(
    async (item) => {
      await associateFetch(item.path, { method: item.method, body: item.body });
    },
    (err) => isLikelyNetworkError(err)
  );
}
