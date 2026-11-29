/** Profile presentation helpers ported from BioText.kt, Presence.kt and UserProfileScreen.kt. */
import { translate, type StringKey } from '../i18n/strings';
import type { Lang } from './time';

export interface ParsedBio {
  text: string;
  quote: string | null;
}

const quoteLine = /^~(.+)~$/m;
const lineBreak = /\r\n|\r|\n/;

/** Stips' last line "~ words ~" is a quote name, shown under the bio in a lighter line. */
export function parseBio(bio: string): ParsedBio {
  const trimmed = bio.trim();
  const match = quoteLine.exec(trimmed);
  if (!match || trimmed.split(lineBreak).length <= 1) return { text: trimmed, quote: null };
  if (match.index + match[0].length !== trimmed.length || !match[1].trim()) return { text: trimmed, quote: null };
  return { text: trimmed.slice(0, match.index).trim(), quote: match[1].trim() };
}

const badgeKeys: Record<string, { male: StringKey; female: StringKey }> = {
  moderator: { male: 'badgeModeratorMale', female: 'badgeModeratorFemale' },
  senior_moderator: { male: 'badgeSeniorModeratorMale', female: 'badgeSeniorModeratorFemale' },
  old_expert: { male: 'badgeExpertMale', female: 'badgeExpertFemale' },
  senior_advisor: { male: 'badgeSeniorAdvisorMale', female: 'badgeSeniorAdvisorFemale' },
};

/** Unknown Stips codes (including custom_rank) are never shown as raw codes. */
export function badgeLabel(code: string, female: boolean, lang: Lang): string | null {
  const keys = badgeKeys[code.trim()];
  return keys ? translate(lang, female ? keys.female : keys.male) : null;
}

/** Stips sends time on the site as a Hebrew span; Hebrew UI shows it as-is, English converts it. */
export function memberForText(raw: string | null | undefined, lang: Lang): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (lang === 'he') return translate(lang, 'memberFor').replace('%1$s', value);
  const years = Number(/(\d+)\s*שנים?/.exec(value)?.[1] ?? (/שנתיים/.test(value) ? 2 : /שנה/.test(value) ? 1 : 0));
  const months = Number(/(\d+)\s*חודשים?/.exec(value)?.[1] ?? (/חודשיים/.test(value) ? 2 : /חודש/.test(value) ? 1 : 0));
  if (!years && !months) return null;
  const parts: string[] = [];
  if (years) parts.push(`${years} year${years === 1 ? '' : 's'}`);
  if (months) parts.push(`${months} month${months === 1 ? '' : 's'}`);
  return translate(lang, 'memberFor').replace('%1$s', parts.join(', '));
}
