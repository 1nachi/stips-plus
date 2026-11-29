import { describe, expect, it } from 'vitest';
import { fullPhotoUrl } from '../src/domain/models';
import { nextBeforeIdParam, nextPageParam, uniqueById } from '../src/domain/paging';
import { badgeLabel, memberForText, parseBio } from '../src/domain/profile';
import { questionItem, thanksMessages } from '../src/domain/parsers';

describe('profile parity helpers', () => {
  it('builds the full photo URL at l, not the avatar size', () => {
    expect(fullPhotoUrl({
      nickname: 'A', userId: 42, photoStamp: '123', anonymous: false, online: false,
      branding: null, highlightName: false, platform: false,
    })).toBe('https://cdn.stips.co.il/photos/user_profile/l/42/123.jpg');
  });

  it('splits a trailing ~quote~ line out of the bio', () => {
    expect(parseBio('שלום\n~ משפט ~')).toEqual({ text: 'שלום', quote: 'משפט' });
    expect(parseBio('~ רק שורה ~')).toEqual({ text: '~ רק שורה ~', quote: null });
  });

  it('maps badge codes and hides unknown ones', () => {
    expect(badgeLabel('senior_advisor', false, 'he')).toBe('עונה בכיר');
    expect(badgeLabel('senior_advisor', true, 'he')).toBe('עונה בכירה');
    expect(badgeLabel('custom_rank', false, 'he')).toBeNull();
    expect(badgeLabel('old_expert', false, 'en')).toBe('Stips expert');
  });

  it('shows active time above the bio in both languages', () => {
    expect(memberForText('6 שנים ו-9 חודשים', 'he')).toBe('בסטיפס כבר 6 שנים ו-9 חודשים');
    expect(memberForText('6 שנים ו-9 חודשים', 'en')).toBe('On Stips for 6 years, 9 months');
  });
});

describe('Stage 2 blocker parsers', () => {
  it('reads a just-posted question returned as a bare item', () => {
    const question = questionItem({ data: { id: 77, q: 'שאלה חדשה', text_content: 'פרטים', tagslist: ['כסף'] } });
    expect(question?.id).toBe(77);
    expect(question?.title).toBe('שאלה חדשה');
  });

  it('reads a thanks message whose author profile is directly under extra', () => {
    const list = thanksMessages([{
      data: { id: 9, msg: 'תודה', time: '2026/11/02 16:00:00' },
      extra: { userid: 8, nickname: 'A' },
      meta: { permissions: { delete: true } },
    }]);
    expect(list[0].author.userId).toBe(8);
    expect(list[0].canDelete).toBe(true);
  });

  it('keeps only new ids and finds older chat history pages', () => {
    expect(uniqueById([{ id: 2 }, { id: 2 }, { id: 1 }])).toEqual([{ id: 2 }, { id: 1 }]);
    expect(nextPageParam([{ id: 2 }], [[{ id: 1 }], [{ id: 2 }]], 2, 1)).toBe(3);
    expect(nextBeforeIdParam([{ id: 5 }, { id: 4 }], [[{ id: 9 }], [{ id: 5 }, { id: 4 }]])).toBe(undefined);
    expect(nextBeforeIdParam([{ id: 5 }, { id: 4 }], [[{ id: 9 }], [{ id: 5 }, { id: 4 }]], 2)).toBe(4);
  });
});
