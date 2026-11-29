/** Shared page guard for Stips object lists, which can repeat their last page. */

export interface Identified {
  id: number;
}

/**
 * Returns the next page number when a list page brought new items. Stips sometimes repeats the previous page
 * instead of ending, so duplicates alone must not look like a next page.
 */
export function nextPageParam<T extends Identified>(
  lastPage: T[],
  allPages: T[][],
  pageParam: number,
  minForMore = 20,
): number | undefined {
  if (lastPage.length < minForMore) return undefined;
  const seen = new Set(allPages.slice(0, -1).flat().map((item) => item.id));
  const fresh = lastPage.filter((item) => !seen.has(item.id));
  return fresh.length > 0 ? pageParam + 1 : undefined;
}

/** Older chat history is keyed by the oldest id, not by a page number. */
export function nextBeforeIdParam<T extends Identified>(lastPage: T[], allPages: T[][], minForMore = 20): number | undefined {
  if (lastPage.length < minForMore) return undefined;
  const seen = new Set(allPages.slice(0, -1).flat().map((item) => item.id));
  if (!lastPage.some((item) => !seen.has(item.id))) return undefined;
  return Math.min(...lastPage.map((item) => item.id));
}

/** Keeps the first copy of each item, in the order the server sent it. */
export function uniqueById<T extends Identified>(items: T[]): T[] {
  const seen = new Set<number>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}
