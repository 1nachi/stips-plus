export type FeedOrder = 'new' | 'hot' | 'mixed';
export type HotWindow = 'week' | 'month';

export interface TagFeed {
  id: string;
  name: string;
  emoji: string;
  tags: string[];
  excluded: string[];
  order: FeedOrder;
  window: HotWindow;
  unansweredOnly: boolean;
  listKeyLike?: string;
}

export const MAX_TAGS = 15;
export const MAX_EXCLUDED = 15;
export const MAX_NAME = 30;
export const MAX_TAG = 40;
export const MAX_FEEDS = 30;

export function cleanTag(raw: string | null | undefined): string | null {
  const tag = raw?.replace(/\s+/g, ' ').trim().replace(/^#/, '').trim() ?? '';
  return tag && tag.length <= MAX_TAG ? tag : null;
}

export function cleanTags(raw: string[], max = MAX_TAGS): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const tag = cleanTag(item);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= max) break;
  }
  return out;
}

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

export function cleanEmoji(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  const first = Array.from(text)[0];
  return first ?? '';
}

export function cleaned(feed: TagFeed): TagFeed {
  return {
    ...feed,
    name: cleanName(feed.name),
    emoji: cleanEmoji(feed.emoji),
    tags: cleanTags(feed.tags),
    excluded: cleanTags(feed.excluded, MAX_EXCLUDED),
    window: feed.window === 'month' ? 'month' : 'week',
    order: feed.order === 'hot' || feed.order === 'mixed' ? feed.order : 'new',
  };
}

export function valid(feed: TagFeed): boolean {
  return feed.name.trim().length > 0 && feed.tags.length > 0;
}

export function feedLabel(feed: TagFeed): string {
  return feed.emoji ? `${feed.emoji} ${feed.name}` : feed.name;
}
