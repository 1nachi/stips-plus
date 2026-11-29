/**
 * The single Stips JSON endpoint, in the same shape the Android client uses. The browser sends it to a
 * same-origin relay (/stips), which adds the site's Referer and User-Agent; everything else — names,
 * JSON fields, plus marker, form POSTs, envelope and pacing — is implemented here.
 */
import { ApiCode, ApiError } from './errors';
import { observeServerDate } from './clock';
import { envelope } from '../domain/parsers';
import { rateGuard } from './rateGuard';

export const PLUS_MARKER = '~MODU_PLUS_SIGN~';
const FORM = 'application/x-www-form-urlencoded; charset=UTF-8';

export interface CallOptions {
  apiParams?: Record<string, unknown>;
  restAction?: string;
  omniobj?: Record<string, unknown>;
  forcePost?: boolean;
}

const hooks: { onBanned?: (write: boolean) => void } = {};

export function setProtocolHooks(next: typeof hooks): void {
  Object.assign(hooks, next);
}

function encodeJson(value: Record<string, unknown>): string {
  return JSON.stringify(value).replace(/\+/g, PLUS_MARKER);
}

export function buildFields(name: string, options: CallOptions): [string, string][] {
  const fields: [string, string][] = [['name', name]];
  if (options.restAction) fields.push(['rest_action', options.restAction]);
  if (options.apiParams) fields.push(['api_params', encodeJson(options.apiParams)]);
  if (options.omniobj) fields.push(['omniobj', encodeJson(options.omniobj)]);
  return fields;
}

export function shouldPost(name: string, options: CallOptions): boolean {
  void name;
  const jsonLength = buildFields('', options)
    .filter(([key]) => key === 'api_params' || key === 'omniobj')
    .reduce((sum, [, value]) => sum + value.length, 0);
  return !!options.forcePost || options.restAction === 'PUT' || options.restAction === 'POST' || jsonLength > 200;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function stipsCall(name: string, options: CallOptions = {}): Promise<unknown> {
  const fields = buildFields(name, options);
  const post = shouldPost(name, options);
  const query = new URLSearchParams(fields);
  const url = post ? '/stips/api' : `/stips/api?${query.toString()}`;

  const wait = rateGuard.acquire();
  if (wait > 0) await sleep(wait);
  const sentAt = Date.now();

  let response: Response;
  try {
    response = await fetch(url, {
      method: post ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: post
        ? { 'Content-Type': FORM, Accept: 'application/json, text/plain, */*' }
        : { Accept: 'application/json, text/plain, */*' },
      body: post ? query.toString() : undefined,
    });
  } catch {
    throw new ApiError(ApiCode.NETWORK);
  }

  if (!response.ok) {
    const error = ApiError.forHttp(response.status);
    if (error.code === ApiCode.RATE_LIMITED || error.code === ApiCode.BLOCKED) {
      const retryAfter = Number(response.headers.get('retry-after')?.trim());
      rateGuard.onLimited(`HTTP ${response.status}`, Number.isFinite(retryAfter) ? retryAfter : null);
    }
    throw error;
  }

  observeServerDate(response.headers.get('date'), Date.now());
  const text = await response.text();
  let data: unknown;
  try {
    data = envelope(text);
  } catch (error) {
    if (error instanceof ApiError && error.code.includes('RATE_LIMIT')) {
      rateGuard.onLimited(`Stips said ${error.code}`);
      throw new ApiError(ApiCode.RATE_LIMITED, error.serverMessage);
    }
    if (error instanceof ApiError && error.code === ApiCode.BANNED) hooks.onBanned?.(post);
    throw error;
  }
  rateGuard.onSuccess(sentAt);
  return data;
}

/** The avatar upload does not use the JSON envelope. */
export async function uploadPhoto(file: File): Promise<string> {
  const wait = rateGuard.acquire();
  if (wait > 0) await sleep(wait);
  const sentAt = Date.now();
  const body = new FormData();
  body.append('file', file, 'photo.jpg');
  let response: Response;
  try {
    response = await fetch('/stips/scripts/upload/photo.asp?photo_type=profile_photo', {
      method: 'POST', credentials: 'same-origin', body,
    });
  } catch {
    throw new ApiError(ApiCode.NETWORK);
  }
  if (!response.ok) throw ApiError.forHttp(response.status);
  rateGuard.onSuccess(sentAt);
  return response.text();
}
