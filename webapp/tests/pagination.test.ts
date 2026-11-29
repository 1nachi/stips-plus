import { describe, expect, it } from 'vitest';

function nextPage(lastPage: Array<{id:number}>, allPages: Array<Array<{id:number}>>, pageParam: number, minForMore = 0) {
  if (lastPage.length === 0) return undefined;
  const seen = new Set(allPages.flat().map((q) => q.id));
  const newCount = lastPage.filter((q) => !seen.has(q.id)).length;
  return newCount > 0 && (minForMore === 0 || lastPage.length >= minForMore) ? pageParam + 1 : undefined;
}

describe('pagination guard', () => {
  it('stops when page is empty', () => {
    expect(nextPage([], [[{id:1}]], 2)).toBeUndefined();
  });
  it('stops when page has only duplicates', () => {
    expect(nextPage([{id:1}], [[{id:1}]], 2, 20)).toBeUndefined();
  });
  it('continues when page has new items and meets min', () => {
    expect(nextPage([{id:2},{id:3}], [[{id:1}]], 1, 2)).toBe(2);
  });
});
