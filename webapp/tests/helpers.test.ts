import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/domain/answerRules';
import { exportThreadMarkdown } from '../src/domain/export';
import { linkifyText } from '../src/domain/text';
import { matchesFeed, sortFeedItems } from '../src/domain/tagFeed';
import type { Answer, Question } from '../src/domain/models';

describe('answerRules', () => {
  it('rejects empty, too long, and repeated Hebrew letters', () => {
    expect(checkAnswer('   ')).toBe('empty');
    expect(checkAnswer('a'.repeat(10_001))).toBe('tooLong');
    expect(checkAnswer('ששש שלום')).toBe('repeatedLetters');
    expect(checkAnswer('תשובה רגילה')).toBeNull();
  });
});

describe('exportThreadMarkdown', () => {
  it('includes question, visible answers, and links', () => {
    const q: Question = {
      id: 1, title: 'שאלה', body: 'תוכן', topics: ['בדיקה'], postedAt: Date.UTC(2026, 0, 1), answerCount: 1, pinCount: 0, channelId: 2,
      author: { nickname: 'u', userId: 1, photoStamp: null, anonymous: false, online: false, branding: null, highlightName: false, platform: false },
      cover: null, link: 'https://example.com', userPinned: false, canEdit: false, canDelete: false, isOwner: false, canReport: false,
    };
    const answers: Answer[] = [{
      id: 2, questionId: 1, text: 'תשובה', postedAt: Date.UTC(2026, 0, 2), score: 3, userVote: 0, flowered: false,
      author: { nickname: 'a', userId: 2, photoStamp: null, anonymous: false, online: false, branding: null, highlightName: false, platform: false },
      links: [{ url: 'https://x.test', title: 'X' }], canEdit: false, isOwner: false, canDelete: false, canReport: true, byAsker: false, edited: false, parentTitle: null,
    }];
    const md = exportThreadMarkdown(q, answers);
    expect(md).toContain('# שאלה');
    expect(md).toContain('https://stips.co.il/ask/1');
    expect(md).toContain('תשובה');
    expect(md).toContain('https://x.test');
  });
});

describe('linkifyText', () => {
  it('splits plain text and urls', () => {
    expect(linkifyText('see https://example.com now')).toEqual([
      { type: 'text', value: 'see ' },
      { type: 'link', value: 'https://example.com' },
      { type: 'text', value: ' now' },
    ]);
  });
});

describe('tag feed helpers', () => {
  it('filters by excluded/unanswered and sorts hot by answers', () => {
    const now = Date.now();
    const feed = { id: '1', name: 'f', emoji: '', tags: ['a'], excluded: ['x'], order: 'hot' as const, window: 'week' as const, unansweredOnly: true };
    const items = [
      { id: 1, answerCount: 0, postedAt: now, topics: ['a'] },
      { id: 2, answerCount: 1, postedAt: now, topics: ['a'] },
      { id: 3, answerCount: 0, postedAt: now, topics: ['a', 'x'] },
    ];
    expect(items.filter((q) => matchesFeed(feed, q)).map((q) => q.id)).toEqual([1]);
    const hot = { ...feed, unansweredOnly: false };
    const filtered = items.filter((q) => matchesFeed(hot, q));
    expect(sortFeedItems(hot, filtered).map((q) => q.id)).toEqual([2, 1]);
  });
});

describe('sanitizeHref', () => {
  it('allows http/https and rejects other protocols', async () => {
    const { sanitizeHref } = await import('../src/domain/text');
    expect(sanitizeHref('https://example.com')).toBe('https://example.com/');
    expect(sanitizeHref('javascript:alert(1)')).toBeNull();
  });
});

describe('sanitizeHref', () => {
  it('rejects javascript urls', async () => {
    const { sanitizeHref } = await import('../src/domain/text');
    expect(sanitizeHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeHref('https://stips.co.il/ask/1')).toBe('https://stips.co.il/ask/1');
  });
});
