import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatInr, formatIstDateTime, readCookieValue } from '../src/lib/api';

describe('admin-web utilities', () => {
  it('extracts cb_csrf_token cleanly from document cookie string', () => {
    const cookieStr = 'foo=bar; cb_csrf_token=abc123def456; other=1';
    assert.equal(readCookieValue(cookieStr, 'cb_csrf_token'), 'abc123def456');
    assert.equal(readCookieValue(cookieStr, 'missing'), null);
  });

  it('formats INR currency amounts and IST timestamps cleanly', () => {
    assert.ok(formatInr(3184.82).includes('3,184.82'));
    assert.equal(formatIstDateTime(null), '—');
    assert.ok(formatIstDateTime('2026-12-01T08:15:00+05:30').includes('2026'));
  });
});
