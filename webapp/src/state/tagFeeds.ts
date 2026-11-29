import { cleaned, MAX_FEEDS, valid, type TagFeed } from '../domain/tagFeed';

const KEY = 'stipsplus.tagFeeds';
const listeners = new Set<() => void>();
let feeds = load();

function load(): TagFeed[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => cleaned(item as TagFeed)).filter(valid).slice(0, MAX_FEEDS);
  } catch {
    return [];
  }
}

function save(next: TagFeed[]) {
  feeds = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export const tagFeeds = {
  subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
  getState: () => feeds,
  newId: () => (globalThis.crypto?.randomUUID?.() ?? `feed-${Date.now()}-${Math.random().toString(36).slice(2)}`),
  save(feed: TagFeed): boolean {
    const nextFeed = cleaned(feed);
    if (!valid(nextFeed)) return false;
    const index = feeds.findIndex((f) => f.id === nextFeed.id);
    if (index >= 0) {
      const next = feeds.slice();
      next[index] = nextFeed;
      save(next);
      return true;
    }
    if (feeds.length >= MAX_FEEDS) return false;
    save([...feeds, nextFeed]);
    return true;
  },
  remove(id: string) { save(feeds.filter((f) => f.id !== id)); },
  move(id: string, by: number) {
    const index = feeds.findIndex((f) => f.id === id);
    const to = index + by;
    if (index < 0 || to < 0 || to >= feeds.length) return;
    const next = feeds.slice();
    const [item] = next.splice(index, 1);
    next.splice(to, 0, item);
    save(next);
  },
};
