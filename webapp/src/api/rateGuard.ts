/** Port of RateGuard.kt: 40 requests at once, then one every 2 s, with a pause on Stips' limit. */
import { ApiCode, ApiError } from './errors';

export class RateGuard {
  static readonly CAPACITY = 40;
  static readonly REFILL_MS = 2_000;
  static readonly BACKGROUND_FLOOR = 20;
  static readonly MAX_DEBT = 5;
  static readonly PROBE_MS = 60_000;
  static readonly STRIKE_GAP_MS = 45_000;

  private tokens = RateGuard.CAPACITY;
  private refilledAt = 0;
  private pausedUntil = 0;
  private nextProbeAt = 0;
  private strikes = 0;
  private lastStrikeAt = 0;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void): () => void => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  get paused(): boolean {
    return this.pausedUntil > Date.now();
  }

  get pauseEndsAt(): number {
    return this.pausedUntil;
  }

  /** Returns how long to wait (ms), or throws during a pause. */
  acquire(now = Date.now()): number {
    if (this.pausedUntil > now) {
      if (now < this.nextProbeAt) throw new ApiError(ApiCode.RATE_LIMITED);
      this.nextProbeAt = now + RateGuard.PROBE_MS;
      this.refill(now);
      this.tokens -= 1;
      return 0;
    }
    this.refill(now);
    if (this.tokens - 1 < -RateGuard.MAX_DEBT) throw new ApiError(ApiCode.THROTTLED);
    this.tokens -= 1;
    return this.tokens >= 0 ? 0 : -this.tokens * RateGuard.REFILL_MS;
  }

  allowBackground(now = Date.now()): boolean {
    this.refill(now);
    return this.pausedUntil <= now && this.tokens >= RateGuard.BACKGROUND_FLOOR;
  }

  onLimited(reason: string, retryAfterSeconds: number | null = null, now = Date.now()): void {
    if (this.strikes > 0 && now - this.lastStrikeAt < RateGuard.STRIKE_GAP_MS) return;
    this.strikes += 1;
    this.lastStrikeAt = now;
    const wait = RateGuard.delayMs(this.strikes, retryAfterSeconds);
    this.pausedUntil = Math.max(this.pausedUntil, now + wait);
    this.nextProbeAt = now + RateGuard.PROBE_MS;
    this.tokens = 0;
    this.refilledAt = now;
    void reason;
    this.emit();
  }

  onSuccess(sentAt: number, _now = Date.now()): void {
    if (this.strikes === 0 && this.pausedUntil === 0) return;
    if (sentAt < this.lastStrikeAt) return;
    this.strikes = 0;
    this.pausedUntil = 0;
    this.lastStrikeAt = 0;
    this.nextProbeAt = 0;
    this.emit();
  }

  reset(now = Date.now()): void {
    this.tokens = RateGuard.CAPACITY;
    this.refilledAt = now;
    this.pausedUntil = 0;
    this.nextProbeAt = 0;
    this.strikes = 0;
    this.lastStrikeAt = 0;
    this.emit();
  }

  private refill(now: number): void {
    if (this.refilledAt === 0) this.refilledAt = now;
    const gained = (now - this.refilledAt) / RateGuard.REFILL_MS;
    if (gained > 0) {
      this.tokens = Math.min(RateGuard.CAPACITY, this.tokens + gained);
      this.refilledAt = now;
    }
  }

  /** 1, 2, 4, 8, 15 minutes; a longer Retry-After wins (capped at an hour). */
  static delayMs(strikes: number, retryAfterSeconds: number | null): number {
    const exponential = Math.min(60_000 * 2 ** Math.min(Math.max(strikes - 1, 0), 4), 15 * 60_000);
    const asked = Math.min(Math.max(retryAfterSeconds ?? 0, 0), 3_600) * 1_000;
    return Math.max(exponential, asked);
  }

  static clock(ms: number): string {
    const seconds = Math.floor((Math.max(0, ms) + 500) / 1_000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
}

export const rateGuard = new RateGuard();
