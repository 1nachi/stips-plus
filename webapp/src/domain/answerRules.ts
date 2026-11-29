/** Checks ported from AnswerRules.kt - Stips rejects these before posting. */
export const MAX_ANSWER_LENGTH = 10_000;

export type AnswerProblem = 'empty' | 'tooLong' | 'repeatedLetters';

const stripped = /[><]/g;
const repeatedLetter = /([\u05d0-\u05d6\u05d8-\u05ea])\1{2,}/;
const repeatedHet = /([\u05d7n])\1{3,}/;

export function hasRepeatedLetters(text: string): boolean {
  const cleaned = text.replace(stripped, '').replace(/\u05de\u05de\u05de\u05e9/g, '');
  return repeatedLetter.test(cleaned) || repeatedHet.test(cleaned);
}

export function checkAnswer(text: string, maxLength = MAX_ANSWER_LENGTH): AnswerProblem | null {
  if (!text.trim()) return 'empty';
  if (text.length > maxLength) return 'tooLong';
  if (hasRepeatedLetters(text)) return 'repeatedLetters';
  return null;
}
