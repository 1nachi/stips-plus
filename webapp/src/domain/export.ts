import type { Answer, Question } from './models';

export function exportThreadMarkdown(question: Question, answers: Answer[]): string {
  const lines: string[] = [];
  lines.push(`# ${question.title || 'Question'}`);
  lines.push('');
  lines.push(`https://stips.co.il/ask/${question.id}`);
  if (question.author.nickname) lines.push(`By: ${question.author.anonymous ? 'Anonymous' : question.author.nickname}`);
  if (question.postedAt) lines.push(`Date: ${new Date(question.postedAt).toISOString()}`);
  if (question.topics.length) lines.push(`Topics: ${question.topics.map((t) => `#${t}`).join(', ')}`);
  if (question.body) {
    lines.push('', question.body);
  }
  if (question.link) lines.push('', `Link: ${question.link}`);
  lines.push('', `## Answers (${answers.length})`, '');
  for (const [i, answer] of answers.entries()) {
    const name = answer.author.anonymous ? 'Anonymous' : (answer.author.nickname || 'Anonymous');
    const meta = [`${i + 1}. **${name}**`, `score ${answer.score}`];
    if (answer.byAsker) meta.push('asker');
    if (answer.isOwner) meta.push('you');
    if (answer.edited) meta.push('edited');
    if (answer.postedAt) meta.push(new Date(answer.postedAt).toISOString());
    lines.push(meta.join(' · '));
    lines.push('', answer.text, '');
    for (const link of answer.links) lines.push(`- ${link.title || link.url}: ${link.url}`);
    if (answer.links.length) lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}
