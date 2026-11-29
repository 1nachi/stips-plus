/** Pure parsers, ported from Parsers.kt. A bad item is skipped, never fatal. */
import { ApiCode, ApiError } from '../api/errors';
import { arr, asArray, asObject, bool, decodedText, int, long, obj, str, text } from './json';
import { SITE_URL, type Answer, type AnswerLink, type AnswerRevision, type AppUser, type Author, type Channel, type ChatMessage,
  type Conversation, type Cover, type HomeSection, type LoginResult, type ProfilePage, type Question,
  type StipsNotification, type UnreadCounts, type UserProfile } from './models';
import { htmlToPlain, inChat } from './text';
import { parseStipsTime } from './time';

/** Reads the {status, error_code, error_msg, data} envelope and returns data. */
export function envelope(payload: string | unknown): unknown {
  let root: unknown;
  if (typeof payload === 'string') {
    try {
      root = JSON.parse(payload);
    } catch {
      throw new ApiError(ApiCode.BAD_RESPONSE);
    }
  } else {
    root = payload;
  }
  const object = asObject(root);
  if (!object) throw new ApiError(ApiCode.BAD_RESPONSE);
  if (str(object, 'status') !== 'ok') {
    throw new ApiError(str(object, 'error_code')?.trim() || ApiCode.GENERAL,
      str(object, 'error_msg')?.trim() || undefined);
  }
  return object.data;
}

function author(profile: unknown, fallbackName?: string | null, anonymousFlag?: boolean | null): Author {
  const p = asObject(profile);
  const anonymous = bool(p, 'anonflg') ?? anonymousFlag ?? false;
  const special = obj(p, 'specialConfig');
  const nickname = str(p, 'nickname')?.trim() || fallbackName?.trim() || '';
  const userId = anonymous ? null : long(p, 'userid');
  const platform = bool(p, 'isPlatfromAdmin') === true || bool(p, 'isPlatformAdmin') === true;
  return {
    nickname: decodedText(nickname) ?? '',
    userId,
    photoStamp: anonymous ? null : str(p, 'photostamp')?.trim() || null,
    anonymous,
    online: bool(p, 'online') ?? false,
    branding: anonymous ? null : str(special, 'itemSpecialRankBranding')?.trim() || null,
    highlightName: !anonymous && bool(special, 'itemNicknameSpecialRankColor') === true,
    platform,
  };
}

function cover(photo: string | null | undefined, contentImage: unknown): Cover | null {
  const small = str(contentImage, 'url_small');
  if (small?.startsWith('https://')) {
    return {
      kind: 'unsplash',
      small,
      medium: str(contentImage, 'url_medium')?.startsWith('https://') ? str(contentImage, 'url_medium')! : small,
      creatorName: str(contentImage, 'creator_name')?.trim() || null,
    };
  }
  const id = photo?.trim();
  if (id && id !== '0' && /^\d+$/.test(id)) return { kind: 'stips', photoId: id };
  return null;
}

export function question(element: unknown): Question | null {
  const item = asObject(element);
  const d = obj(item, 'data');
  const id = long(d, 'id');
  if (!d || id === null) return null;
  const extra = obj(item, 'extra');
  const permissions = obj(obj(item, 'meta'), 'permissions');
  const link = text(d, 'q_link')?.trim();
  return {
    id,
    title: text(d, 'q')?.trim() ?? '',
    body: text(d, 'text_content')?.trim() ?? '',
    topics: (arr(d, 'tagslist') ?? []).map(decodedText).map((t) => t?.trim() ?? '').filter(Boolean),
    postedAt: parseStipsTime(str(d, 'time')),
    answerCount: int(d, 'answer_count') ?? 0,
    pinCount: int(d, 'pin_count') ?? 0,
    channelId: int(d, 'channel_id') ?? 0,
    author: author(obj(extra, 'item_profile'), str(d, 'name'), bool(d, 'anonflg')),
    cover: cover(str(d, 'photo'), obj(extra, 'content_image')),
    link: link?.startsWith('http') ? link : null,
    userPinned: int(d, 'user_pinned') === 1,
    canEdit: bool(permissions, 'edit') ?? false,
    canDelete: bool(permissions, 'delete') === true || bool(permissions, 'deleteWithoutMsg') === true,
    isOwner: bool(permissions, 'itemOwner') ?? false,
    canReport: bool(permissions, 'report') ?? false,
    raw: item ? JSON.stringify(item) : undefined,
  };
}

export function questions(data: unknown): Question[] {
  return (asArray(data) ?? []).map(question).filter((q): q is Question => q !== null);
}

export function questionItem(data: unknown): Question | null {
  // omniobj GET wraps an existing question in omniOmniObj. A just-posted question can come back as the bare item.
  return question(obj(data, 'omniOmniObj') ?? data);
}

export function answer(element: unknown): Answer | null {
  const item = asObject(element);
  const d = obj(item, 'data');
  const id = long(d, 'id');
  if (!d || id === null) return null;
  const extra = obj(item, 'extra');
  const permissions = obj(obj(item, 'meta'), 'permissions');
  const links: AnswerLink[] = [];
  for (let n = 1; n <= 3; n += 1) {
    const url = text(d, `link${n}`)?.trim();
    if (url?.startsWith('http')) links.push({ url, title: text(d, `link${n}name`)?.trim() || null });
  }
  return {
    id,
    questionId: long(d, 'askid') ?? 0,
    text: text(d, 'a')?.trim() ?? '',
    postedAt: parseStipsTime(str(d, 'time')),
    score: int(d, 'votes_score') ?? 0,
    userVote: int(extra, 'userVote') ?? 0,
    flowered: bool(extra, 'flowered') ?? false,
    author: author(obj(extra, 'item_profile'), str(d, 'name'), bool(d, 'anonflg')),
    links,
    canEdit: bool(permissions, 'edit') ?? false,
    isOwner: bool(permissions, 'itemOwner') ?? false,
    canDelete: bool(permissions, 'delete') === true || bool(permissions, 'deleteWithoutMsg') === true,
    canReport: bool(permissions, 'report') ?? false,
    byAsker: bool(extra, 'parentItemCreatorResponse') ?? false,
    edited: bool(d, 'revision_flg') === true,
    parentTitle: text(extra, 'parent_item_title')?.trim() || null,
    raw: item ? JSON.stringify(item) : undefined,
  };
}

export function answers(data: unknown): Answer[] {
  return (asArray(data) ?? []).map(answer).filter((a): a is Answer => a !== null);
}

export function answerRevisions(data: unknown): AnswerRevision[] {
  return (asArray(data) ?? []).map((element) => {
    const item = asObject(element);
    const d = obj(item, 'data');
    if (!d) return null;
    let before: Record<string, unknown> | null = null;
    const json = str(d, 'jsonstring');
    if (json) {
      try { before = asObject(JSON.parse(json)); } catch { before = null; }
    }
    const links = before && Object.keys(before).some((k) => k.startsWith('link'))
      ? [1, 2, 3].flatMap((n) => {
          const url = text(before, `link${n}`)?.trim();
          if (!url || !(url.startsWith('http://') || url.startsWith('https://'))) return [];
          return [{ url, title: text(before, `link${n}name`)?.trim() || null }];
        })
      : null;
    return {
      text: before ? (text(before, 'a')?.trim() ?? null) : null,
      links,
      editor: str(d, 'editor')?.trim() || null,
      time: parseStipsTime(str(d, 'time')),
      timeText: text(obj(item, 'extra'), 'hebrew_time')?.trim() || null,
    } satisfies AnswerRevision;
  }).filter((r): r is AnswerRevision => r !== null);
}

export function login(data: unknown): LoginResult | null {
  const d = asObject(data);
  const user = obj(d, 'appUser');
  if (!user) return null;
  const nick = str(user, 'nickname') || str(user, 'name') || null;
  return {
    token: str(d, 'a_token')?.trim() || null,
    userId: long(user, 'id') ?? long(user, 'userid'),
    safeFilter: bool(user, 'safeFilter') ?? bool(user, 'safe_filter') ?? true,
    nickname: nick ? decodedText(nick) : null,
  };
}

export function loginRejected(data: unknown): boolean {
  const d = asObject(data);
  return bool(d, 'logged') === false && !obj(d, 'appUser');
}

export function profile(data: unknown): UserProfile | null {
  const root = asObject(data);
  const item = obj(root, 'omniOmniObj') ?? root;
  const d = obj(item, 'data');
  const id = long(d, 'id');
  if (!d || id === null) return null;
  const extra = obj(item, 'extra');
  const itemProfile = obj(extra, 'item_profile');
  const special = obj(itemProfile, 'specialConfig');
  return {
    userId: id,
    nickname: text(d, 'nickname') ?? '',
    points: int(d, 'points') ?? 0,
    female: int(d, 'gender') === 2,
    photoStamp: (str(extra, 'photostamp') || str(itemProfile, 'photostamp'))?.trim() || null,
    online: bool(itemProfile, 'online') ?? false,
    branding: str(special, 'itemSpecialRankBranding')?.trim() || null,
    highlightName: bool(special, 'itemNicknameSpecialRankColor') === true,
    platform: bool(itemProfile, 'isPlatfromAdmin') === true || bool(itemProfile, 'isPlatformAdmin') === true,
    background: (str(special, 'profileBackground')?.match(/#[0-9a-fA-F]{6}\b/g) ?? []),
    raw: item ? JSON.stringify(item) : undefined,
  };
}

export function profilePage(data: unknown): ProfilePage | null {
  const d = asObject(data);
  if (!d) return null;
  const page = obj(d, 'user_profile_page');
  const bio = text(obj(page, 'data'), 'text_status')?.trim() || text(d, 'profile_quote')?.trim() || null;
  const badges = arr(d, 'badges') ?? [];
  // custom_rank has its own readable label; never show the raw code as a badge.
  const names = badges.map((b) => str(asObject(b), 'name')?.trim()).filter((n): n is string => !!n && n !== 'custom_rank');
  const age = int(d, 'age');
  return {
    questions: int(d, 'questions') ?? 0,
    answers: int(d, 'answers') ?? 0,
    flowers: int(d, 'flowers') ?? 0,
    activeSince: str(d, 'hebrew_active_since')?.trim() || null,
    age: age !== null && age >= 1 && age <= 120 ? age : null,
    badges: names,
    customBadges: badges
      .filter((b) => str(asObject(b), 'name') === 'custom_rank')
      .map((b) => text(asObject(b), 'label')?.trim())
      .filter((n): n is string => !!n),
    bio,
    bioEditable: bool(obj(obj(page, 'meta'), 'permissions'), 'edit') ?? false,
    hideAge: bool(d, 'hideAge') === true,
    hideStats: bool(d, 'hideStats') === true,
    raw: JSON.stringify(d),
  };
}

export function chartPoints(data: unknown): Array<{ time: number; count: number }> {
  return (arr(asObject(data), 'chartData') ?? []).flatMap((element) => {
    const p = asObject(element);
    const time = parseStipsTime(str(p, 'time'));
    if (!p || time === null) return [];
    return [{ time, count: Math.max(0, int(p, 'actionsCount') ?? 0) }];
  }).sort((a, b) => a.time - b.time);
}

export function homeSections(data: unknown): HomeSection[] {
  const results = arr(asObject(data), 'results') ?? [];
  const sections = new Map<string, HomeSection>();
  for (const element of results) {
    const e = asObject(element);
    if (!e) continue;
    const topic = str(e, 'elementType') === 'topic' ? text(e, 'name')?.trim() || null : null;
    const title = topic || text(e, 'title')?.trim() || text(e, 'name')?.trim();
    if (!title) continue;
    const list = (arr(e, 'items') ?? []).map(question).filter((q): q is Question => q !== null);
    if (!list.length) continue;
    const existing = sections.get(title);
    if (existing) {
      for (const q of list) if (!existing.questions.some((other) => other.id === q.id)) existing.questions.push(q);
    } else {
      sections.set(title, { title, questions: list, topic });
    }
  }
  return [...sections.values()];
}

export function notifications(data: unknown): StipsNotification[] {
  return (asArray(data) ?? []).flatMap((element) => {
    const n = asObject(element);
    const id = long(n, 'id');
    if (!n || id === null) return [];
    const targetId = long(n, 'linkItemId');
    let target: StipsNotification['target'] = null;
    if (targetId !== null) {
      if (str(n, 'linkPageName') === 'ask') {
        const answerId = long(n, 'linkItemExtraId') ?? long(n, 'answerId') ?? long(n, 'answer_id');
        target = { kind: 'question', id: targetId, answerId };
      }
      if (str(n, 'linkPageName') === 'profile') target = { kind: 'profile', id: targetId };
    }
    const html = htmlToPlain(str(n, 'contentHtml'));
    const msg = text(n, 'msgText')?.trim() || '';
    const time = parseStipsTime(str(n, 'time'));
    return [{
      id,
      text: html || msg,
      type: str(n, 'type') ?? '',
      viewed: bool(n, 'viewed') ?? true,
      time,
      target,
      note: html ? msg || null : null,
      pointsRemoved: Math.max(0, int(n, 'pointsRemoved') ?? 0),
      raw: JSON.stringify(n),
    }];
  });
}

export function unreadCounts(data: unknown): UnreadCounts {
  const d = asObject(data);
  return {
    messages: Math.max(0, int(d, 'messagesCount') ?? 0),
    notifications: Math.max(0, int(d, 'notificationsCount') ?? 0),
  };
}

export function appUser(data: unknown): AppUser | null {
  const u = obj(asObject(data), 'appUser');
  const id = long(u, 'id');
  if (!u || id === null) return null;
  const gender = str(u, 'gender') ?? '';
  const banData = obj(u, 'ban');
  const banned = bool(banData, 'banned') === true ? banData : null;
  const moderator = str(u, 'moderator')?.trim().toLowerCase();
  return {
    id,
    points: int(u, 'points'),
    flowers: int(u, 'flowersCount'),
    safeFilter: bool(u, 'safeFilter') ?? true,
    female: gender === 'female' || gender === '2',
    moderator: moderator && ['regular', 'senior', 'admin'].includes(moderator) ? moderator : null,
    ban: banned ? {
      message: htmlToPlain(str(banned, 'msg')) || null,
      endsText: text(banned, 'endDateText')?.trim() || null,
    } : null,
  };
}

export function conversations(data: unknown, myUserId: number | null): Conversation[] {
  const list = arr(asObject(data), 'messages') ?? [];
  return list.flatMap((element) => {
    const m = asObject(element);
    const profile = obj(m, 'itemProfile') ?? obj(m, 'item_profile');
    const other = author(profile);
    if (!m || other.userId === null) return [];
    return [{
      other,
      lastMessage: inChat(str(m, 'msg') ?? '').trim(),
      time: parseStipsTime(str(m, 'time')),
      timeText: str(m, 'hebrew_time') ?? null,
      unread: int(m, 'newCount') ?? int(m, 'new_count') ?? 0,
      lastFromMe: myUserId !== null && long(m, 'fromuserid') === myUserId,
    }];
  });
}

export function messages(data: unknown): ChatMessage[] {
  const list = arr(asObject(data), 'messages') ?? [];
  return list.flatMap((element) => {
    const m = asObject(element);
    const id = long(m, 'id');
    if (!m || id === null) return [];
    return [{
      id,
      text: inChat(str(m, 'msg') ?? '').trim(),
      time: parseStipsTime(str(m, 'time')),
      fromUserId: long(m, 'fromuserid'),
      toUserId: long(m, 'touserid'),
    }];
  });
}

/** `item.autotags` / `item.tag_suggest` answer with a top-level `tags` array. */
export function tags(data: unknown): string[] {
  const root = asObject(data);
  const raw = arr(root, 'tags') ?? arr(obj(root, 'results'), 'tags') ?? [];
  return [...new Set(raw.map(decodedText).map((t) => t?.trim() ?? '').filter(Boolean))];
}

export function newId(data: unknown): number | null {
  return long(asObject(data), 'newid');
}

export function urlTitle(data: unknown): string | null {
  return text(obj(asObject(data), 'results'), 'title')?.trim() || null;
}

export function followState(data: unknown): boolean | null {
  return bool(obj(asObject(data), 'results'), 'notificationsRegistered');
}

export function askAllowance(data: unknown): { allowed: boolean; maxPerDay: number | null } {
  const r = obj(asObject(data), 'results');
  return { allowed: bool(r, 'allowed') ?? true, maxPerDay: int(r, 'maxPerDay') };
}

export interface PenPalPost {
  id: number;
  text: string;
  time: number | null;
  author: Author;
  canDelete: boolean;
}

export function penPals(data: unknown): PenPalPost[] {
  return (asArray(data) ?? []).flatMap((element) => {
    const item = asObject(element);
    const d = obj(item, 'data');
    const id = long(d, 'id');
    if (!d || id === null || bool(d, 'active') === false) return [];
    const permissions = obj(obj(item, 'meta'), 'permissions');
    return [{
      id,
      text: text(d, 'msg')?.trim() ?? '',
      time: parseStipsTime(str(d, 'time')),
      author: author(obj(obj(item, 'extra'), 'item_profile'), null, false),
      canDelete: bool(permissions, 'delete') === true || bool(permissions, 'deleteWithoutMsg') === true,
    }];
  });
}

/** users/Search: profiles in the shape of item_profile. */
export function thanksMessages(data: unknown): Array<{ id: number; text: string; time: number | null; author: Author; canDelete: boolean }> {
  return (asArray(data) ?? []).flatMap((element) => {
    const item = asObject(element);
    const d = obj(item, 'data');
    const id = long(d, 'id');
    if (!item || !d || id === null) return [];
    const perms = obj(obj(item, 'meta'), 'permissions');
    const extra = obj(item, 'extra');
    return [{
      id,
      text: text(d, 'msg')?.trim() ?? '',
      time: parseStipsTime(str(d, 'time')),
      author: author(obj(extra, 'item_profile') ?? extra, null, false),
      canDelete: bool(perms, 'deleteWithoutMsg') === true || bool(perms, 'delete') === true,
    }];
  });
}

export function userSearch(data: unknown): Author[] {
  const profiles = arr(obj(asObject(data), 'results'), 'profiles') ?? [];
  const found = profiles.map((p) => author(p, null, false))
    .filter((a) => a.userId !== null && a.nickname.trim());
  return found.filter((a, index) => found.findIndex((b) => b.userId === a.userId) === index);
}

export function galleryPhotos(data: unknown): string[] {
  const photos = arr(asObject(data), 'photos') ?? [];
  return [...new Set(photos.map((p) => str(asObject(p), 'photo_id')?.trim() ?? '')
    .filter((id) => /^\d+$/.test(id)))];
}

export function flowerSent(data: unknown): boolean {
  return bool(asObject(data), 'flowerSent') === true;
}

export function channelsFromAsset(value: string): Channel[] {
  let root: unknown;
  try {
    root = JSON.parse(value);
  } catch {
    return [];
  }
  const channels = arr(asObject(root), 'channels') ?? [];
  return channels.flatMap((element) => {
    const c = asObject(element);
    const id = long(c, 'id');
    const name = str(c, 'name')?.trim();
    if (!c || id === null || !name) return [];
    const colors = (arr(c, 'colors') ?? [])
      .map((item) => typeof item === 'string' ? item : '')
      .flatMap((item) => item.match(/#[0-9a-fA-F]{6}\b/g) ?? []);
    return [{ id, name, nameEn: str(c, 'nameEn') ?? null, icon: str(c, 'icon') ?? '', colors }];
  });
}

export function shareUrl(question: Question): string {
  return `${SITE_URL}/ask/${question.id}`;
}
