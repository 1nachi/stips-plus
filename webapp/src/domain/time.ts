/** Stips sends local Israel time without a zone, e.g. "2026/11/02 16:59:56". */

const zone = 'Asia/Jerusalem';
const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: zone,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function zonedParts(epochMs: number) {
  const parts = formatter.formatToParts(new Date(epochMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get('year'), month: get('month'), day: get('day'),
    hour: get('hour'), minute: get('minute'), second: get('second'),
  };
}

/** Parses Israel wall time to epoch ms, including DST. */
export function parseStipsTime(value: string | null | undefined): number | null {
  if (!value?.trim()) return null;
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{1,2}):(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, h, min, s] = match.map(Number);
  const wall = Date.UTC(y, m - 1, d, h, min, s);
  // Converge: the offset between wall time and UTC can change across DST.
  let guess = wall;
  for (let i = 0; i < 2; i += 1) {
    const p = zonedParts(guess);
    const renderedWall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += wall - renderedWall;
  }
  return Number.isFinite(guess) ? guess : null;
}

export function secondsAgo(then: number | null, now: number): number | null {
  if (then === null) return null;
  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  return seconds < 60 ? seconds : null;
}

export type Lang = 'he' | 'en';

/** Coarse relative time. Under a minute the web client can show seconds, as the app does. */
export function formatAgo(then: number | null, now: number, lang: Lang, countSeconds = true): string {
  if (then === null) return '';
  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  if (countSeconds && seconds < 60) return lang === 'he' ? `לפני ${seconds} שנ'` : `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return lang === 'he' ? 'עכשיו' : 'just now';
  if (minutes < 60) return lang === 'he' ? `לפני ${minutes} דק'` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return lang === 'he' ? `לפני ${hours} שע'` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return lang === 'he' ? `לפני ${days} ימים` : `${days}d ago`;
  return new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-US', {
    day: 'numeric', month: 'short', year: days > 365 ? 'numeric' : undefined,
  }).format(new Date(then));
}

/** The site's random_order_number: 1000 × weekday (Sunday 0) + 100 × hour + minute / 5. */
export function homeFeedOrder(date = new Date()): number {
  const parts = zonedParts(date.getTime());
  const sundayZero = (new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()) % 7;
  return 1000 * sundayZero + 100 * parts.hour + Math.floor(parts.minute / 5);
}
