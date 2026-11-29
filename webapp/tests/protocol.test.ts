import { describe, expect, it } from 'vitest';
import { buildFields, PLUS_MARKER, shouldPost } from '../src/api/protocol';
import { RateGuard } from '../src/api/rateGuard';
import { parseStipsTime, homeFeedOrder } from '../src/domain/time';

describe('protocol encoding', () => {
  it('replaces + with Stips marker in json fields', () => {
    const fields = buildFields('item.autotags', { apiParams: { title: 'C++' } });
    const value = fields.find(([k]) => k === 'api_params')?.[1] ?? '';
    expect(value).toContain(PLUS_MARKER);
    expect(value).not.toContain('+');
  });

  it('uses GET for small reads and POST for writes/large payloads', () => {
    expect(shouldPost('objectlist', { apiParams: { page: 1 } })).toBe(false);
    expect(shouldPost('omniobj', { restAction: 'PUT', omniobj: { objType: 'ask', data: { q: 'hi' } } })).toBe(true);
    expect(shouldPost('user.login', { apiParams: { email: 'a', password: 'b', auth_token: '' }, forcePost: true })).toBe(true);
  });
});

describe('RateGuard', () => {
  it('computes exponential backoff with Retry-After cap', () => {
    expect(RateGuard.delayMs(1, null)).toBe(60_000);
    expect(RateGuard.delayMs(2, null)).toBe(120_000);
    expect(RateGuard.delayMs(5, null)).toBe(900_000);
    expect(RateGuard.delayMs(1, 7200)).toBe(3_600_000);
  });

  it('pauses and allows one probe after the probe interval', () => {
    const guard = new RateGuard();
    guard.onLimited('HTTP 429', null, 1_000);
    expect(() => guard.acquire(1_500)).toThrow();
    expect(guard.acquire(1_000 + RateGuard.PROBE_MS)).toBe(0);
  });
});

describe('Stips time', () => {
  it('parses local Israel wall time', () => {
    const ms = parseStipsTime('2026/11/02 16:59:56');
    expect(ms).toBeTypeOf('number');
    expect(Number.isFinite(ms)).toBe(true);
  });

  it('computes home feed order', () => {
    // A stable UTC date; the function converts to Jerusalem internally.
    const order = homeFeedOrder(new Date('2026-11-29T10:07:00Z'));
    expect(order).toBeGreaterThan(0);
  });
});
