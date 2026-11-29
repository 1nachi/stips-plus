/** The app's read/write operations. Same endpoint names and fields as StipsRepository.kt. */
import { stipsCall } from './protocol';
import { session } from './session';
import { isDemo } from './mode';
import {
  answerRevisions as parseAnswerRevisions, answers as parseAnswers, askAllowance as parseAskAllowance, conversations as parseConversations,
  flowerSent, followState as parseFollowState, galleryPhotos as parseGalleryPhotos, homeSections as parseHomeSections,
  messages as parseMessages, newId, notifications as parseNotifications, profile as parseProfile,
  profilePage as parseProfilePage, questionItem as parseQuestionItem,
  questions as parseQuestions, tags as parseTags, unreadCounts as parseUnreadCounts,
  urlTitle, userSearch, penPals as parsePenPals, thanksMessages as parseThanksMessages, chartPoints as parseChartPoints,
} from '../domain/parsers';
import type { PenPalPost } from '../domain/parsers';
import {
  demoAnswers, demoAuthor, demoConversations, demoProfile, demoQuestions, demoQuestion,
} from '../demo/fixtures';
import { homeFeedOrder, parseStipsTime } from '../domain/time';
import type { Answer, AnswerRevision, Author, ChartPoint, ChatMessage, Conversation, HomeSection, ProfilePage, Question, StipsNotification, ThanksMessage, UnreadCounts, UserProfile } from '../domain/models';

export interface FeedQuery {
  sort?: 'new' | 'hot';
  topic?: string;
  channelName?: string;
  page?: number;
  myList?: 'asked' | 'ansed' | 'pinned';
}

export interface AskDraft {
  title: string;
  body: string;
  tags: string[];
  link?: string | null;
  photoId?: string | null;
  anonymous: boolean;
  nickname?: string | null;
  channelId?: number | null;
}

function account<T>(block: () => Promise<T>): Promise<T> {
  return session.withSession(false, block);
}

export async function feedPage(query: FeedQuery): Promise<Question[]> {
  const page = query.page ?? 1;
  if (isDemo()) return query.topic ? demoQuestions.filter((q) => q.topics.includes(query.topic!)) : demoQuestions;
  const params: Record<string, unknown> = {};
  if (query.myList) {
    params.method = 'ask.user_activity';
    params.for_current_user = true;
    params.filter_section_name = query.myList;
  } else if (query.sort === 'hot') {
    params.method = 'ask.hot';
    params.filter_section_name = 'now';
  } else {
    params.method = 'ask.new';
  }
  if (query.channelName) params.channel = query.channelName;
  if (query.topic) params.topic = query.topic;
  params.page = page;
  if (!query.myList) params.safe_filter = session.getState().safeFilter;
  const data = query.myList
    ? await account(() => stipsCall('objectlist', { apiParams: params }))
    : await stipsCall('objectlist', { apiParams: params });
  return parseQuestions(data);
}

export async function homeSections(page = 1, personal = false): Promise<HomeSection[]> {
  if (isDemo()) return [{
    title: 'היום בסטיפס', topic: null,
    questions: demoQuestions,
  }];
  const params = {
    page, random_order_number: homeFeedOrder(), feed_type: personal ? 'userRelated' : 'todayItems',
    extra_time: false,
  };
  const data = personal
    ? await account(() => stipsCall('feed.get', { apiParams: params }))
    : await stipsCall('feed.get', { apiParams: params });
  return parseHomeSections(data);
}

export async function question(id: number): Promise<Question> {
  if (isDemo()) return { ...demoQuestion, id };
  const data = await stipsCall('omniobj', {
    restAction: 'GET', omniobj: { objType: 'ask', data: { id } },
  });
  return parseQuestionItem(data) ?? Promise.reject(new Error('Question not found'));
}

export async function answers(questionId: number): Promise<Answer[]> {
  if (isDemo()) return demoAnswers;
  return parseAnswers(await stipsCall('objectlist', {
    apiParams: { method: 'ans.for_item', askid: questionId },
  }));
}

export async function answerRevisions(answerId: number): Promise<AnswerRevision[]> {
  if (isDemo()) return [];
  return parseAnswerRevisions(await stipsCall('objectlist', {
    apiParams: { method: 'omniobj_revision.for_item', itemid: answerId, itemObjType: 'ans' },
  }));
}

export async function postAnswer(questionId: number, text: string, anonymous: boolean, link?: string): Promise<number | null> {
  if (isDemo()) return 1;
  return account(async () => {
    const state = session.getState();
    const nickname = anonymous ? (state.safeFilter ? 'אנונימית' : 'אנונימי') : state.nickname ?? '';
    const data: Record<string, unknown> = {
      objType: 'ans',
      data: { askid: questionId, name: nickname, anonflg: anonymous, a: text },
    };
    if (link) (data.data as Record<string, unknown>).link1 = link;
    return newId(await stipsCall('omniobj', { restAction: 'PUT', omniobj: data }));
  });
}

export async function editAnswer(answerId: number, text: string): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('omniobj', {
    restAction: 'POST',
    omniobj: { objType: 'ans', data: { id: answerId, a: text, link1: '', link1name: '' } },
  }));
}

export async function reportItem(objType: 'ask' | 'ans' | 'penfriendsitem', id: number, reason: string): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('reports.send', {
    apiParams: { itemid: id, itemtype: objType, reason, reason_id: 0 }, forcePost: true,
  }));
}

export async function hideItem(objType: 'ask' | 'ans' | 'penfriendsitem', id: number, authorId?: number | null): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('smartdata.get', {
    apiParams: {
      namespace: 'ask', unit: 'BlockContent', id, objType,
      ...(authorId ? { blockUser: true } : {}),
    },
  }));
}

export async function deleteItem(objType: 'ask' | 'ans' | 'penfriendsitem', id: number): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('omniobj', {
    restAction: 'DELETE', omniobj: { objType, data: { id } },
  }));
}

export async function detachQuestion(id: number): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('item.set_anonymous', {
    apiParams: { objType: 'ask', id },
  }));
}

export async function detachAnswer(id: number): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('item.set_anonymous', {
    apiParams: { objType: 'ans', id },
  }));
}

export async function editQuestion(id: number, title: string, body: string, tags: string[], link: string | null): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('omniobj', {
    restAction: 'POST',
    omniobj: { objType: 'ask', data: { id, q: title, text_content: body, tagslist: tags, q_link: link ?? '' } },
  }));
}

export async function vote(answerId: number, value: number): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('item.vote', {
    apiParams: { objType: 'ans', vote: value, id: answerId },
  }));
}

export async function setPinned(questionId: number, pinned: boolean): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('item.add_pin', {
    apiParams: { id: questionId, minus: !pinned },
  }));
}

export async function setFollowing(questionId: number, follow: boolean): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('item.notifications_register', {
    apiParams: { objType: 'ask', id: questionId, add: follow },
  }));
}

export async function sendFlower(answerId: number): Promise<boolean> {
  if (isDemo()) return true;
  return account(async () => flowerSent(await stipsCall('item.send_flower', {
    apiParams: { id: answerId }, forcePost: true,
  })));
}

export async function userProfile(userId: number): Promise<UserProfile> {
  if (isDemo()) return { ...demoProfile, userId };
  const data = await stipsCall('omniobj', {
    restAction: 'GET', omniobj: { objType: 'user', data: { id: userId } },
  });
  const found = parseProfile(data);
  if (!found) throw new Error('Profile not found');
  return found;
}

export async function profilePage(userId: number): Promise<ProfilePage> {
  if (isDemo()) {
    return {
      questions: 12, answers: 87, flowers: 31, activeSince: 'לפני 6 שנים', age: 34,
      badges: [], customBadges: ['עוזר לקהילה'], bio: 'אוהב לעזור וגם לשאול.',
      bioEditable: userId === demoProfile.userId, hideAge: false, hideStats: false,
    };
  }
  const data = await stipsCall('profile.page_data', { apiParams: { userid: userId } });
  const page = parseProfilePage(data);
  if (!page) throw new Error('Profile page not found');
  return page;
}

/** Own My List only. Other profiles show flower-received answers, not this parameter. */
export async function userQuestions(_userId: number, kind: 'asked' | 'ansed' | 'pinned' = 'asked'): Promise<Question[]> {
  if (isDemo()) return demoQuestions;
  return account(async () => parseQuestions(await stipsCall('objectlist', {
    apiParams: { method: 'ask.user_activity', for_current_user: true, filter_section_name: kind },
  })));
}

/** Answers of a user that received a flower, shown on every profile's Activity tab. */
export async function floweredAnswers(userId: number, page = 1): Promise<Answer[]> {
  if (isDemo()) return demoAnswers;
  return parseAnswers(await stipsCall('objectlist', {
    apiParams: { method: 'ans.flower_for_user', userid: userId, page },
  }));
}

export async function notifications(page = 1): Promise<StipsNotification[]> {
  if (isDemo()) {
    return demoAnswers.slice(0, 2).map((_a, index) => ({
      id: 7000 + index,
      text: index === 0 ? 'התקבלו 2 תשובות חדשות לשאלה: איפה אני אכיר עוד מישהו עכשיו' : 'קיבלת פרח על התשובה שלך',
      type: index === 0 ? 'answers' : 'flower', viewed: false,
      time: Date.now() - (index + 1) * 60_000, target: { kind: 'question', id: demoQuestion.id },
      note: null, pointsRemoved: 0,
    }));
  }
  return account(async () => parseNotifications(await stipsCall('notifications.list', {
    apiParams: { page },
  })));
}

export async function unreadCounts(): Promise<UnreadCounts> {
  if (isDemo()) return { messages: 2, notifications: 2 };
  return account(async () => parseUnreadCounts(await stipsCall('messages.count', { apiParams: {} })));
}

export async function conversations(page = 1): Promise<Conversation[]> {
  if (isDemo()) return demoConversations;
  return account(async () => parseConversations(
    await stipsCall('messages.list', { apiParams: { page } }), session.getState().userId,
  ));
}

/** One thread page. `beforeId` null asks for the newest page; otherwise it asks for older history. */
export async function thread(userId: number, beforeId: number | null = null): Promise<ChatMessage[]> {
  if (isDemo()) {
    const chat = demoConversations.find((c) => c.other.userId === userId) ?? demoConversations[0];
    return [
      { id: 1, text: 'היי, תודה שעזרת לי בשאלה', time: parseStipsTime('2026/11/02 13:50:00'), fromUserId: chat.other.userId, toUserId: 1001 },
      { id: 2, text: chat.lastMessage, time: chat.time, fromUserId: 1001, toUserId: chat.other.userId },
    ];
  }
  const data = await account(() => stipsCall('messages.from_user', {
    apiParams: beforeId === null
      ? { userid: userId, msgid: 0, first_load: true }
      : { userid: userId, msgid: beforeId, history: true },
  }));
  return parseMessages(data).sort((a, b) => a.id - b.id);
}

export async function newerMessages(userId: number, afterId: number): Promise<ChatMessage[]> {
  if (isDemo()) return [];
  const data = await account(() => stipsCall('messages.from_user', {
    apiParams: { userid: userId, msgid: afterId, first_load: false },
  }));
  return parseMessages(data).sort((a, b) => a.id - b.id);
}

export async function sendMessage(userId: number, text: string): Promise<number | null> {
  if (isDemo()) return Date.now();
  return account(async () => newId(await stipsCall('messages.send', {
    apiParams: { touserid: userId, msg: text }, forcePost: true,
  })));
}

export async function searchUsers(query: string): Promise<Author[]> {
  if (isDemo()) return [demoAuthor];
  return userSearch(await stipsCall('smartdata.get', {
    apiParams: { namespace: 'users', unit: 'Search', q: query },
  }));
}

export async function suggestedTags(title: string): Promise<string[]> {
  if (isDemo()) return ['אהבה', 'כסף'];
  const data = await stipsCall('item.autotags', { apiParams: { title } });
  return parseTags(data);
}

export async function galleryPhotos(tags: string[]): Promise<string[]> {
  if (isDemo()) return [];
  return parseGalleryPhotos(await stipsCall('photos.tag_gallery', { apiParams: { tags } }));
}

export async function penPalPosts(page = 1): Promise<PenPalPost[]> {
  if (isDemo()) {
    return [{
      id: 1, text: 'מחפשים מישהו לדבר איתו על ספרים טובים?',
      time: Date.now() - 600_000, author: demoAuthor, canDelete: false,
    }];
  }
  return parsePenPals(await stipsCall('objectlist', {
    apiParams: { method: 'penfriendsitem.new', page },
  }));
}

export async function postPenPal(textValue: string): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('omniobj', {
    restAction: 'PUT', omniobj: { objType: 'penfriendsitem', data: { msg: textValue } },
  }));
}

export async function askAllowance(): Promise<{ allowed: boolean; maxPerDay: number | null }> {
  if (isDemo()) return { allowed: true, maxPerDay: 5 };
  return account(async () => parseAskAllowance(await stipsCall('smartdata.get', {
    apiParams: { namespace: 'ask', unit: 'DailyAskCount' },
  })));
}

export async function askQuestion(draft: AskDraft): Promise<number> {
  if (isDemo()) return demoQuestion.id + 1;
  return account(async () => {
    const data: Record<string, unknown> = {
      q: draft.title, q_link: draft.link ?? '', text_content: draft.body,
      tagslist: draft.tags, ask_type: 11,
    };
    if (draft.photoId) data.photo = draft.photoId;
    if (draft.anonymous) {
      data.anonflg = true;
      data.name = draft.nickname ?? '';
    }
    if (draft.channelId !== null && draft.channelId !== undefined) data.channel_id = draft.channelId;
    const id = newId(await stipsCall('omniobj', {
      restAction: 'PUT', omniobj: { objType: 'ask', data },
    }));
    if (!id) throw new Error('Stips did not return the new question');
    return id;
  });
}

export async function followState(questionId: number): Promise<boolean | null> {
  if (isDemo()) return false;
  return account(async () => followStateOf(await stipsCall('smartdata.get', {
    apiParams: { namespace: 'ask', unit: 'AskAdditionalData', id: questionId },
  })));
}

function followStateOf(data: unknown): boolean | null {
  return parseFollowState(data);
}

export async function linkTitle(url: string): Promise<string | null> {
  if (isDemo()) return null;
  try {
    return urlTitle(await stipsCall('smartdata.get', {
      apiParams: { namespace: 'utils', unit: 'GetUrlMeta', url },
    }));
  } catch {
    return null;
  }
}

export async function updateBio(text: string): Promise<void> {
  if (isDemo()) return;
  const userId = session.getState().userId;
  if (userId === null) return;
  await account(() => stipsCall('omniobj', {
    apiParams: { createIfNotExist: true }, restAction: 'POST',
    omniobj: { objType: 'user_profile_page', data: { userid: userId, text_status: text } },
  }));
}

export async function thanksWall(userId: number, page = 1): Promise<ThanksMessage[]> {
  if (isDemo()) return page === 1 ? [{
    id: 1, text: 'תודה על העזרה!', time: Date.now() - 3_600_000, author: demoAuthor, canDelete: false,
  }] : [];
  return parseThanksMessages(await stipsCall('objectlist', {
    apiParams: { objType: 'thanksmsg', userid: userId, page },
  }));
}

export async function writeThanks(userId: number, text: string): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('omniobj', {
    restAction: 'PUT',
    omniobj: { objType: 'thanksmsg', data: { msg: text, touserid: userId } },
  }));
}

export async function deleteThanks(messageId: number): Promise<void> {
  if (isDemo()) return;
  await account(() => stipsCall('omniobj', {
    restAction: 'DELETE',
    omniobj: { objType: 'thanksmsg', data: { id: messageId } },
  }));
}

export async function profileChart(userId: number, action: 'ans' | 'ask' | 'flowers'): Promise<ChartPoint[]> {
  if (isDemo()) return [];
  return parseChartPoints(await stipsCall('profile.actions_chart', {
    apiParams: { userid: userId, action },
  }));
}
