import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getOfferSlaLabel, haversineDistanceMeters } from '../src/lib/helpers';
import { OfflineMutationQueue, type QueueStorage } from '../src/lib/offlineQueueCore';

function createMemoryStorage(): QueueStorage {
  const map = new Map<string, string>();
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
  };
}

describe('associate-mobile offline mutation queue & helpers', () => {
  it('persists queued visit mutations across app reloads and flushes FIFO on reconnect', async () => {
    const storage = createMemoryStorage();
    const queue1 = new OfflineMutationQueue(storage);

    await queue1.enqueue({
      label: 'Task 1 complete',
      path: '/visits/v1/tasks/t1',
      method: 'PATCH',
      body: { isCompleted: true },
    });
    await queue1.enqueue({
      label: 'Vitals log',
      path: '/visits/v1/vitals',
      method: 'POST',
      body: { systolicBp: 124, diastolicBp: 80 },
    });

    // Simulate app restart with fresh OfflineMutationQueue instance reading same AsyncStorage
    const queue2 = new OfflineMutationQueue(storage);
    const loaded = await queue2.load();
    assert.equal(loaded.length, 2);

    // First flush succeeds on item 1, then hits network failure on item 2
    const sentPaths: string[] = [];
    let attempt = 0;
    const res1 = await queue2.flush(
      async (item) => {
        attempt += 1;
        if (attempt === 2) {
          throw new TypeError('Network request failed');
        }
        sentPaths.push(item.path);
      },
      (err) => err instanceof TypeError
    );

    assert.equal(res1.syncedCount, 1);
    assert.equal(res1.remainingCount, 1);
    assert.deepEqual(sentPaths, ['/visits/v1/tasks/t1']);

    // Reconnect flush delivers remaining item 2
    const res2 = await queue2.flush(
      async (item) => {
        sentPaths.push(item.path);
      },
      (err) => err instanceof TypeError
    );

    assert.equal(res2.syncedCount, 1);
    assert.equal(res2.remainingCount, 0);
    assert.deepEqual(sentPaths, ['/visits/v1/tasks/t1', '/visits/v1/vitals']);
  });

  it('computes 200m geofence Haversine distance and offer SLA countdown', () => {
    const nearDist = haversineDistanceMeters(18.5074, 73.8077, 18.5077, 73.8077);
    const farDist = haversineDistanceMeters(18.5074, 73.8077, 18.5115, 73.8077);
    assert.ok(nearDist <= 200);
    assert.ok(farDist > 200);

    const now = new Date('2026-12-05T10:00:00Z');
    assert.equal(getOfferSlaLabel('2026-12-05T08:30:00Z', 4, now), '2h 30m left to respond');
    assert.equal(getOfferSlaLabel('2026-12-05T04:00:00Z', 4, now), 'SLA Due Now');
  });
});
