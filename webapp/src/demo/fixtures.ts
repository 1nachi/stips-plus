import answersJson from './data/answers.json';
import feedJson from './data/feed_new.json';
import messagesJson from './data/messages_list.json';
import questionJson from './data/question_item.json';
import channelsJson from './data/channels.json';
import { answers, channelsFromAsset, conversations, envelope, questionItem, questions } from '../domain/parsers';
import type { Author, Question, UserProfile } from '../domain/models';

export const demoQuestions = questions(envelope(feedJson));
export const demoAnswers = answers(envelope(answersJson));
export const demoQuestion: Question = questionItem(envelope(questionJson)) ?? demoQuestions[0];
export const demoConversations = conversations(envelope(messagesJson), 1001);
export const demoChannels = channelsFromAsset(JSON.stringify(channelsJson));

export const demoAuthor: Author = {
  nickname: 'משתמש לדוגמה', userId: 1001, photoStamp: '5174315841858',
  anonymous: false, online: true, branding: null, highlightName: false, platform: false,
};

export const demoProfile: UserProfile = {
  userId: 1001,
  nickname: demoAuthor.nickname,
  points: 420,
  female: false,
  photoStamp: demoAuthor.photoStamp,
  online: true,
  branding: null,
  highlightName: false,
  platform: false,
  background: [],
};
