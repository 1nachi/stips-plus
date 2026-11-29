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

export function matchesFeed(feed: TagFeed, question: { answerCount: number; topics: string[]; postedAt?: number | null }): boolean {
  if (feed.unansweredOnly && question.answerCount > 0) return false;
  const tags = new Set(question.topics.map((t) => t.toLowerCase()));
  if (feed.excluded.some((t) => tags.has(t.toLowerCase()))) return false;
  if (!feed.tags.some((t) => tags.has(t.toLowerCase()))) return false;
  if (feed.order === 'hot') {
    const ageMs = Date.now() - (question.postedAt ?? 0);
    const limit = feed.window === 'month' ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    if ((question.postedAt ?? 0) > 0 && ageMs > limit) return false;
  }
  return true;
}

export function sortFeedItems<T extends { id: number; answerCount: number; postedAt: number | null; topics: string[] }>(feed: TagFeed, items: T[]): T[] {
  if (feed.order === 'hot') return [...items].sort((a, b) => b.answerCount - a.answerCount || (b.postedAt ?? 0) - (a.postedAt ?? 0) || b.id - a.id);
  if (feed.order === 'mixed') {
    const byTag = feed.tags.map((tag) => items.filter((q) => q.topics.some((t) => t.toLowerCase() === tag.toLowerCase())));
    const out: T[] = []; const seen = new Set<number>();
    for (let i = 0; out.length < items.length && i < 400; i++) {
      let added = false;
      for (const bucket of byTag) {
        const q = bucket[i]; if (!q || seen.has(q.id)) continue;
        seen.add(q.id); out.push(q); added = true;
      }
      if (!added && byTag.every((b) => i >= b.length)) break;
    }
    for (const q of items) if (!seen.has(q.id)) out.push(q);
    return out;
  }
  return [...items].sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0) || b.id - a.id);
}
