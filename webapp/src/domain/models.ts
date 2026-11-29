export const SITE_URL = 'https://stips.co.il';
export const CDN_URL = 'https://cdn.stips.co.il';

export interface Author {
  nickname: string;
  userId: number | null;
  photoStamp: string | null;
  anonymous: boolean;
  online: boolean;
  branding: string | null;
  highlightName: boolean;
  platform: boolean;
}

export function avatarUrl(author: Author, large = false): string | null {
  if (author.anonymous || !author.userId || !author.photoStamp) return null;
  const size = large ? 'a' : 't';
  return `${CDN_URL}/photos/user_profile/${size}/${author.userId}/${author.photoStamp}.jpg`;
}

/** The largest photo Stips keeps, for the full-screen viewer (`l`, not the `a` avatar size). */
export function fullPhotoUrl(author: Author): string | null {
  if (author.anonymous || !author.userId || !author.photoStamp) return null;
  return `${CDN_URL}/photos/user_profile/l/${author.userId}/${author.photoStamp}.jpg`;
}

export type Cover =
  | { kind: 'stips'; photoId: string }
  | { kind: 'unsplash'; small: string; medium: string; creatorName: string | null };

export function coverUrl(cover: Cover, size: 'thumbnail' | 'large' | 'full'): string {
  if (cover.kind === 'stips') {
    const part = size === 'thumbnail' ? 's' : size === 'large' ? 'w400' : 'z';
    return `${CDN_URL}/photos/${part}/${cover.photoId}.jpg`;
  }
  if (size === 'full') {
    return cover.medium.replace(/([?&])w=\d+/, (_m, prefix: string) => `${prefix}w=1080`);
  }
  return size === 'thumbnail' ? cover.small : cover.medium;
}

export interface Question {
  id: number;
  title: string;
  body: string;
  topics: string[];
  postedAt: number | null;
  answerCount: number;
  pinCount: number;
  channelId: number;
  author: Author;
  cover: Cover | null;
  link: string | null;
  userPinned: boolean;
  canEdit: boolean;
  canDelete: boolean;
  isOwner: boolean;
  canReport: boolean;
  raw?: string;
}

export function questionUrl(question: Question): string {
  return `${SITE_URL}/ask/${question.id}`;
}

export interface AnswerLink {
  url: string;
  title: string | null;
}

export interface Answer {
  id: number;
  questionId: number;
  text: string;
  postedAt: number | null;
  score: number;
  userVote: number;
  flowered: boolean;
  author: Author;
  links: AnswerLink[];
  canEdit: boolean;
  isOwner: boolean;
  canDelete: boolean;
  canReport: boolean;
  byAsker: boolean;
  edited: boolean;
  parentTitle: string | null;
  raw?: string;
}

export interface AnswerRevision {
  text: string | null;
  links: AnswerLink[] | null;
  editor: string | null;
  time: number | null;
  timeText: string | null;
}

export interface UserProfile {
  userId: number;
  nickname: string;
  points: number;
  female: boolean;
  photoStamp: string | null;
  online: boolean;
  branding: string | null;
  highlightName: boolean;
  platform: boolean;
  background: string[];
  raw?: string;
}

export interface ProfilePage {
  questions: number;
  answers: number;
  flowers: number;
  activeSince: string | null;
  age: number | null;
  badges: string[];
  customBadges: string[];
  bio: string | null;
  bioEditable: boolean;
  hideAge: boolean;
  hideStats: boolean;
  raw?: string;
}

export interface ThanksMessage {
  id: number;
  text: string;
  time: number | null;
  author: Author;
  canDelete: boolean;
}

export interface ChartPoint {
  time: number;
  count: number;
}

export interface AppUser {
  id: number;
  points: number | null;
  flowers: number | null;
  safeFilter: boolean;
  female: boolean;
  moderator: string | null;
  ban: { message: string | null; endsText: string | null } | null;
}

export interface LoginResult {
  token: string | null;
  userId: number | null;
  safeFilter: boolean;
  nickname: string | null;
}

export interface HomeSection {
  title: string;
  questions: Question[];
  topic: string | null;
}

export interface Conversation {
  other: Author;
  lastMessage: string;
  time: number | null;
  timeText: string | null;
  unread: number;
  lastFromMe: boolean;
}

export interface ChatMessage {
  id: number;
  text: string;
  time: number | null;
  fromUserId: number | null;
  toUserId: number | null;
}

export interface StipsNotification {
  id: number;
  text: string;
  type: string;
  viewed: boolean;
  time: number | null;
  target: { kind: 'question' | 'profile'; id: number; answerId?: number | null } | null;
  note: string | null;
  pointsRemoved: number;
  raw?: string;
}

export interface UnreadCounts {
  messages: number;
  notifications: number;
}

export interface Channel {
  id: number;
  name: string;
  nameEn: string | null;
  icon: string;
  colors: string[];
}
