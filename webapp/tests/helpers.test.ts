import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../src/domain/answerRules';
import { exportThreadMarkdown } from '../src/domain/export';
import { linkifyText } from '../src/domain/text';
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
