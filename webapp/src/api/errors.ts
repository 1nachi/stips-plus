/** Port of ApiException.kt. Codes get turned into plain words by the UI. */
export const ApiCode = {
  NETWORK: 'NETWORK',
  HTTP: 'HTTP',
  RATE_LIMITED: 'RATE_LIMITED',
  THROTTLED: 'THROTTLED',
  BLOCKED: 'BLOCKED',
  SERVER: 'SERVER',
  BAD_RESPONSE: 'BAD_RESPONSE',
  NOT_SIGNED_IN: 'NOT_SIGNED_IN',
  NOT_FOUND: 'API_ERROR_EOF',
  BANNED: 'API_ERROR_BANNED',
  GENERAL: 'API_ERROR_GENERAL',
} as const;

const TRANSIENT = new Set<string>([
  ApiCode.NETWORK, ApiCode.HTTP, ApiCode.RATE_LIMITED, ApiCode.THROTTLED,
  ApiCode.BLOCKED, ApiCode.SERVER, ApiCode.BAD_RESPONSE,
]);

// "מחובר" and "התחבר" as in Stips' "not signed in" messages.
const SIGNED_OUT_WORDS = ['מחובר', 'התחבר'];

export class ApiError extends Error {
  readonly code: string;
  readonly serverMessage?: string;

  constructor(code: string, serverMessage?: string) {
    super([code, serverMessage].filter(Boolean).join(' '));
    this.name = 'ApiError';
    this.code = code;
    this.serverMessage = serverMessage;
  }

  get isNetwork(): boolean {
    return this.code === ApiCode.NETWORK;
  }

  get isTransient(): boolean {
    return TRANSIENT.has(this.code);
  }

  get looksSignedOut(): boolean {
    return this.code === ApiCode.NOT_SIGNED_IN ||
      (!TRANSIENT.has(this.code) && !!this.serverMessage && SIGNED_OUT_WORDS.some((w) => this.serverMessage!.includes(w)));
  }

  isAuth(): boolean {
    return this.looksSignedOut;
  }

  static forHttp(status: number): ApiError {
    if (status === 429) return new ApiError(ApiCode.RATE_LIMITED, 'HTTP 429');
    if (status === 403) return new ApiError(ApiCode.BLOCKED, 'HTTP 403');
    if (status >= 500) return new ApiError(ApiCode.SERVER, `HTTP ${status}`);
    return new ApiError(ApiCode.HTTP, `HTTP ${status}`);
  }
}
