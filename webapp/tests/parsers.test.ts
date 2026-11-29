import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answers, conversations, envelope, notifications, questionItem, questions, thanksMessages, unreadCounts, userSearch } from '../src/domain/parsers';

const fixture = (name: string) => JSON.parse(readFileSync(resolve(__dirname, '../../app/src/test/resources/fixtures', name), 'utf8'));

describe('envelope', () => {
  it('returns data on ok', () => {
    expect(envelope(fixture('feed_new.json'))).toBeTypeOf('object');
  });

  it('throws on error envelopes', () => {
    expect(() => envelope({ status: 'err', error_code: 'NOPE', error_msg: 'bad' })).toThrow();
  });
});

describe('questions', () => {
  it('parses feed items and skips bad ones', () => {
    const list = questions(envelope(fixture('feed_new.json')));
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(19745126);
    expect(list[0].author.nickname).toBe('משתמש לדוגמה');
    expect(list[0].author.userId).toBe(1001);
    expect(list[0].topics).toContain('כסף');
    expect(list[1].author.anonymous).toBe(true);
    expect(list[1].cover?.kind).toBe('unsplash');
  });

  it('parses question item shape', () => {
    const q = questionItem(envelope(fixture('question_item.json')));
    expect(q?.id).toBe(19745077);
    expect(q?.title).toContain('אכיר');
    expect(q?.answerCount).toBe(13);
  });
});

describe('answers', () => {
  it('parses answers and links', () => {
    const list = answers(envelope(fixture('answers.json')));
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(105021432);
    expect(list[0].flowered).toBe(true);
    expect(list[0].userVote).toBe(1);
    expect(list[0].links[0].url).toBe('https://example.com/a');
    expect(list[1].links).toHaveLength(0); // javascript: link rejected
  });
});

describe('conversations/messages', () => {
  it('parses conversation list and skips missing profiles', () => {
    const list = conversations(envelope(fixture('messages_list.json')), 1001);
    expect(list).toHaveLength(2);
    expect(list[0].other.nickname).toBe('יעל');
    expect(list[0].unread).toBe(2);
    expect(list[0].lastFromMe).toBe(false);
    expect(list[1].lastFromMe).toBe(true);
  });
});

describe('misc parsers', () => {
  it('parses unread counts defensively', () => {
    expect(unreadCounts({ messagesCount: '3', notificationsCount: -1 })).toEqual({ messages: 3, notifications: 0 });
  });

  it('dedupes user search by id', () => {
    const list = userSearch({ results: { profiles: [
      { userid: 7, nickname: 'A' },
      { userid: 7, nickname: 'A again' },
      { userid: 8, nickname: 'B' },
    ] } });
    expect(list.map((a) => a.userId)).toEqual([7, 8]);
  });

  it('parses notification targets including answer anchors', () => {
    const list = notifications([{
      id: 1, contentHtml: '<p>new answer</p>', msgText: '', type: 'x', viewed: false, time: '2026/11/02 16:00:00',
      linkPageName: 'ask', linkItemId: 99, linkItemExtraId: 42,
    }]);
    expect(list[0].target).toEqual({ kind: 'question', id: 99, answerId: 42 });
  });

  it('parses thanks wall messages and delete permission', () => {
    const list = thanksMessages([{
      objType: 'thanksmsg',
      data: { id: 5, msg: 'תודה!', time: '2026/11/02 16:00:00' },
      extra: { item_profile: { nickname: 'A', userid: 7, uphoto: 's', active: true } },
      meta: { permissions: { deleteWithoutMsg: true } },
    }]);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(5);
    expect(list[0].text).toBe('תודה!');
    expect(list[0].author.userId).toBe(7);
    expect(list[0].canDelete).toBe(true);
  });

  it('parses profile chart points', async () => {
    const { chartPoints } = await import('../src/domain/parsers');
    expect(chartPoints({ chartData: [
      { time: '2026/11/02 00:00:00', actionsCount: 3 },
      { time: '2026/10/26 00:00:00', actionsCount: 1 },
    ] })).toEqual([
      { time: expect.any(Number), count: 1 },
      { time: expect.any(Number), count: 3 },
    ]);
  });
});
