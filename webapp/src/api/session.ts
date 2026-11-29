/**
 * Session handling ported from SessionStore.kt. The ASP session cookie stays with the browser (same-origin
 * relay); only the auth token is remembered, in sessionStorage rather than localStorage. There is no
 * browser equivalent of Android's Keystore, so the token is forgotten when the tab closes and never stored
 * in a place a persistent script can read indefinitely. The password is never saved.
 */
import { ApiCode, ApiError } from './errors';
import { stipsCall } from './protocol';
import { appUser, login, loginRejected, profile as parseProfile } from '../domain/parsers';
import { demoAuthor, demoProfile } from '../demo/fixtures';
import { isDemo } from './mode';

const KEY = 'stipsplus.session';
const FRESH_MS = 10 * 60_000;
const RELOGIN_COOLDOWN_MS = 30_000;

export interface SessionState {
  signedIn: boolean;
  token: string | null;
  userId: number | null;
  nickname: string | null;
  points: number | null;
  flowers: number | null;
  safeFilter: boolean;
  ban: { message: string | null; endsText: string | null } | null;
  expired: boolean;
}

const EMPTY: SessionState = {
  signedIn: false, token: null, userId: null, nickname: null, points: null,
  flowers: null, safeFilter: true, ban: null, expired: false,
};

interface Stored {
  token: string;
  userId: number;
  nickname: string | null;
  points: number | null;
  safeFilter: boolean;
}

class SessionStore {
  private state: SessionState = EMPTY;
  private liveToken: string | null = null;
  private confirmedAt = 0;
  private loggedInAt = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();

  getState = (): SessionState => this.state;

  subscribe = (listener: () => void): () => void => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(next: Partial<SessionState>): void {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((listener) => listener());
  }

  private save(): void {
    if (!this.state.token || this.state.userId === null) return;
    const stored: Stored = {
      token: this.state.token, userId: this.state.userId, nickname: this.state.nickname,
      points: this.state.points, safeFilter: this.state.safeFilter,
    };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(stored));
    } catch {
      // Private browsing can refuse storage; the in-memory session still works.
    }
  }

  restore(): void {
    if (isDemo()) return;
    try {
      const raw = sessionStorage.getItem(KEY);
      if (!raw) return;
      const stored = JSON.parse(raw) as Stored;
      if (!stored.token || !stored.userId) return;
      this.state = {
        ...EMPTY, signedIn: true, token: stored.token, userId: stored.userId,
        nickname: stored.nickname ?? null, points: stored.points ?? null, safeFilter: stored.safeFilter ?? true,
      };
      void this.ensureSession().catch((error) => {
        if (error instanceof ApiError && error.isAuth()) this.expire(true);
      });
    } catch {
      sessionStorage.removeItem(KEY);
    }
  }

  async signIn(email: string, password: string): Promise<void> {
    if (isDemo()) {
      this.liveToken = 'demo-token';
      this.confirmedAt = Date.now();
      this.loggedInAt = this.confirmedAt;
      this.emit({
        signedIn: true, token: 'demo-token', userId: demoAuthor.userId,
        nickname: demoAuthor.nickname, points: demoProfile.points, flowers: 12, ban: null, expired: false,
      });
      this.save();
      return;
    }
    const data = await stipsCall('user.login', {
      apiParams: { email: email.trim(), password, auth_token: '' }, forcePost: true,
    });
    const result = login(data);
    if (!result?.token || result.userId === null) throw new ApiError(ApiCode.BAD_RESPONSE);
    this.liveToken = result.token;
    this.confirmedAt = Date.now();
    this.loggedInAt = this.confirmedAt;
    this.emit({
      signedIn: true, token: result.token, userId: result.userId,
      nickname: result.nickname, safeFilter: result.safeFilter, ban: null, expired: false,
    });
    this.save();
    await Promise.all([this.refreshProfile(), this.refreshAccount()]);
  }

  async ensureSession(force = false, verify = false): Promise<boolean> {
    const token = this.state.token;
    if (!token) throw new ApiError(ApiCode.NOT_SIGNED_IN);
    if (isDemo()) return false;
    return this.withLock(async () => {
      const at = Date.now();
      const live = this.liveToken === token;
      if (!force && !verify && live && at - this.confirmedAt < FRESH_MS) return false;
      if (force && live && at - this.loggedInAt < RELOGIN_COOLDOWN_MS) return false;
      if (!force && live && await this.stillSignedIn()) {
        this.confirmedAt = at;
        return false;
      }
      const data = await stipsCall('user.login', {
        apiParams: { auth_token: token }, forcePost: true,
      });
      if (loginRejected(data)) {
        this.expire(true);
        throw new ApiError(ApiCode.NOT_SIGNED_IN);
      }
      const result = login(data);
      if (!result?.userId) throw new ApiError(ApiCode.BAD_RESPONSE);
      const nextToken = result.token ?? token;
      this.liveToken = nextToken;
      this.confirmedAt = at;
      this.loggedInAt = at;
      this.emit({ expired: false });
      if (nextToken !== token) {
        this.emit({ token: nextToken, userId: result.userId, safeFilter: result.safeFilter });
        this.save();
      }
      return true;
    });
  }

  private async stillSignedIn(): Promise<boolean> {
    try {
      const user = appUser(await stipsCall('user.get_app_user'));
      const same = !!user && user.id === this.state.userId;
      if (same && user) this.mergeAccount(user);
      return same;
    } catch (error) {
      if (error instanceof ApiError && error.isTransient) throw error;
      return false;
    }
  }

  private mergeAccount(user: NonNullable<ReturnType<typeof appUser>>): void {
    this.emit({
      points: user.points, flowers: user.flowers, safeFilter: user.safeFilter, ban: user.ban,
    });
  }

  async refreshAccount(): Promise<void> {
    if (!this.state.signedIn || isDemo()) return;
    try {
      const user = appUser(await stipsCall('user.get_app_user'));
      if (user && user.id === this.state.userId) this.mergeAccount(user);
    } catch {
      // Only for display: keep the values we had.
    }
  }

  async refreshProfile(): Promise<void> {
    const userId = this.state.userId;
    if (userId === null || isDemo()) return;
    try {
      const data = await stipsCall('omniobj', {
        restAction: 'GET', omniobj: { objType: 'user', data: { id: userId } },
      });
      const found = parseProfile(data);
      if (found && this.state.userId === userId) {
        this.emit({ nickname: found.nickname, points: found.points });
        this.save();
      }
    } catch {
      // Keep the profile we had.
    }
  }

  /** Account calls restore the session first and retry once if Stips says the user is signed out. */
  async withSession<T>(verify: boolean, block: () => Promise<T>): Promise<T> {
    try {
      await this.ensureSession(verify);
    } catch (error) {
      if (error instanceof ApiError && error.isAuth()) this.expire(true);
      throw error;
    }
    try {
      return await block();
    } catch (error) {
      if (!(error instanceof ApiError) || !error.looksSignedOut) throw error;
      try {
        await this.ensureSession(true);
      } catch (refreshError) {
        if (refreshError instanceof ApiError && refreshError.isAuth()) this.expire(true);
        throw refreshError;
      }
      return block();
    }
  }

  async signOut(): Promise<void> {
    if (this.state.signedIn && !isDemo()) {
      try {
        await stipsCall('user.logout');
      } catch {
        // Signing out locally still succeeds.
      }
    }
    this.expire(false);
  }

  private expire(expired = false): void {
    this.liveToken = null;
    this.confirmedAt = 0;
    this.loggedInAt = 0;
    this.state = { ...EMPTY, expired };
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Ignore storage failures.
    }
    this.listeners.forEach((listener) => listener());
  }

  ackExpired(): void {
    if (!this.state.expired) return;
    this.emit({ expired: false });
  }

  private withLock<T>(block: () => Promise<T>): Promise<T> {
    const run = this.chain.then(block, block);
    this.chain = run.catch(() => undefined);
    return run;
  }
}

export const session = new SessionStore();
