const KEY = 'stipsplus.blocks';

interface BlockState {
  items: string[];
  authors: number[];
}

function key(objType: string, id: number): string {
  return `${objType}:${id}`;
}

function load(): BlockState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { items: [], authors: [] };
    const parsed = JSON.parse(raw) as Partial<BlockState>;
    return {
      items: Array.isArray(parsed.items) ? parsed.items.filter((x): x is string => typeof x === 'string') : [],
      authors: Array.isArray(parsed.authors) ? parsed.authors.filter((x): x is number => typeof x === 'number') : [],
    };
  } catch {
    return { items: [], authors: [] };
  }
}

let state = load();
const listeners = new Set<() => void>();

function save(next: BlockState) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export const blocks = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getState: () => state,
  isBlocked(objType: string, id: number, authorId?: number | null): boolean {
    if (state.items.includes(key(objType, id))) return true;
    return authorId != null && state.authors.includes(authorId);
  },
  block(objType: string, id: number, authorId?: number | null) {
    const next = {
      items: state.items.includes(key(objType, id)) ? state.items : [...state.items, key(objType, id)],
      authors: authorId != null && !state.authors.includes(authorId) ? [...state.authors, authorId] : state.authors,
    };
    save(next);
  },
  unblock(objType: string, id: number, authorId?: number | null) {
    save({
      items: state.items.filter((x) => x !== key(objType, id)),
      authors: authorId != null ? state.authors.filter((x) => x !== authorId) : state.authors,
    });
  },
};
