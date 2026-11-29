/** Pure text helpers ported from TextUtils.kt and the parts of StipsEmoji.kt the UI needs. */

const entity = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/g;
const lineBreaks = /<br\s*\/?>|<\/p>|<\/div>/gi;
const tags = /<[^>]+>/g;

const namedEntities: Record<string, string> = {
  amp: '&', AMP: '&', lt: '<', LT: '<', gt: '>', GT: '>', quot: '"', QUOT: '"',
  apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·',
  times: '×', divide: '÷', deg: '°', copy: '©', reg: '®', trade: '™', euro: '€',
  shy: '\u00ad', lrm: '\u200e', rlm: '\u200f', zwj: '\u200d', zwnj: '\u200c',
};

/** Decode once: "&gt;" → ">", "&amp;lt;" → "&lt;". Unknown entities stay as written. */
export function decodeEntities(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(entity, (match, body: string) => {
    let decoded: string | undefined;
    if (body.startsWith('#x') || body.startsWith('#X')) {
      decoded = codePoint(Number.parseInt(body.slice(2), 16));
    } else if (body.startsWith('#')) {
      decoded = codePoint(Number.parseInt(body.slice(1), 10));
    } else {
      decoded = namedEntities[body];
    }
    return decoded ?? match;
  });
}

function codePoint(code: number): string | undefined {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff
    ? String.fromCodePoint(code)
    : undefined;
}

export function htmlToPlain(html: string | null | undefined): string {
  if (!html?.trim()) return '';
  const withBreaks = html.replace(lineBreaks, '\n').replace(tags, '');
  return decodeEntities(withBreaks)
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

const shortcodes: Record<string, string> = {
  nerd: '🤓', smile: '😄', smiley: '😃', grin: '😁', joy: '😂', wink: '😉',
  heart: '❤️', heart_eyes: '😍', thumbsup: '👍', thumbsdown: '👎', clap: '👏',
 cry: '😢', sob: '😭', thinking: '🤔', eyes: '👀', fire: '🔥', star: '⭐',
  flower: '🌸', tulip: '🌷', rose: '🌹', ok_hand: '👌', wave: '👋',
};

/** Old Stips apps put shortcodes like :nerd: in chat messages. */
export function inChat(value: string): string {
  return value.replace(/:([a-z0-9_+-]+):/gi, (match, name: string) => shortcodes[name.toLowerCase()] ?? match);
}

/** Strips emojis from questions and answers (Stips does not keep them there). */
export function stripEmojis(value: string): string {
  return value.replace(
    /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu,
    '',
  );
}

/** Carets at the start of an answer ("^^", "4^") point that many answers up the thread. */
export function replyDepth(value: string): number | null {
  const match = /^\s*(\d+)?\^+\s*/.exec(value);
  if (!match || !/\^/.test(match[0])) return null;
  return match[1] ? Number(match[1]) : (match[0].match(/\^/g) ?? []).length;
}

const urlRe = /https?:\/\/[^\s<>"')]+/g;

export function sanitizeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function linkifyText(value: string): Array<{ type: 'text' | 'link'; value: string }> {
  const parts: Array<{ type: 'text' | 'link'; value: string }> = [];
  let last = 0;
  for (const match of value.matchAll(urlRe)) {
    const index = match.index ?? 0;
    const raw = match[0].replace(/[),.!?;:]+$/g, '');
    if (index > last) parts.push({ type: 'text', value: value.slice(last, index) });
    parts.push({ type: 'link', value: raw });
    last = index + raw.length;
  }
  if (last < value.length) parts.push({ type: 'text', value: value.slice(last) });
  return parts.length ? parts : [{ type: 'text', value }];
}
