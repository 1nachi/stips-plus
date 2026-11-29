/** Stips' Date header sets "how long ago" labels, so a wrong local clock cannot skew them. */
let offsetMs = 0;
let lastDateHeader: string | null = null;

export function observeServerDate(dateHeader: string | null | undefined, receivedAt = Date.now()): void {
  if (!dateHeader) return;
  const serverTime = Date.parse(dateHeader);
  if (Number.isFinite(serverTime)) {
    offsetMs = serverTime - receivedAt;
    lastDateHeader = dateHeader;
  }
}

export function now(): number {
  return Date.now() + offsetMs;
}

export function lastServerDate(): string | null {
  return lastDateHeader;
}
