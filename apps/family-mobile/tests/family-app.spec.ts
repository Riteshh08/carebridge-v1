import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computePackGstPreview,
  formatInr,
  getVisitCountdownLabel,
} from '../src/lib/helpers';

describe('family-mobile helpers', () => {
  it('computes accurate upcoming visit countdown labels', () => {
    const now = new Date('2026-12-05T10:00:00+05:30');
    assert.equal(getVisitCountdownLabel('2026-12-05', now), 'Today');
    assert.equal(getVisitCountdownLabel('2026-12-06', now), 'Tomorrow');
    assert.equal(getVisitCountdownLabel('2026-12-15', now), 'In 10 days');
    assert.equal(getVisitCountdownLabel('2026-12-01', now), 'Completed / Past');
  });

  it('calculates 18% GST (CGST + SGST) breakdown for INR care packs', () => {
    const gst = computePackGstPreview(2699, 18);
    assert.equal(gst.subtotal, 2699);
    assert.equal(gst.tax, 485.82);
    assert.equal(gst.cgst + gst.sgst, gst.tax);
    assert.equal(gst.total, 3184.82);
    assert.ok(formatInr(gst.total).includes('3,184.82'));
  });
});
