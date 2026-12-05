import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionButton, FieldCard, OfflineSyncBanner, StatusPill } from '../src/components/UiPrimitives';
import { offlineQueue } from '../src/lib/offlineQueue';

describe('associate-mobile React Native UI components', () => {
  it('renders FieldCard, ActionButton, and StatusPill cleanly', () => {
    const html = renderToStaticMarkup(
      <FieldCard>
        <StatusPill status="APPROVED" />
        <ActionButton label="Verify GPS & Check In" onPress={() => {}} />
      </FieldCard>
    );
    assert.ok(html.includes('APPROVED'));
    assert.ok(html.includes('Verify GPS'));
  });

  it('renders OfflineSyncBanner when offline mutations are queued', async () => {
    await offlineQueue.enqueue({
      label: 'Test offline vitals',
      path: '/visits/v1/vitals',
      method: 'POST',
      body: { systolicBp: 120 },
    });

    const html = renderToStaticMarkup(<OfflineSyncBanner />);
    assert.ok(html.includes('1 offline update(s) waiting to sync'));
    assert.ok(html.includes('Sync Now'));
  });
});
