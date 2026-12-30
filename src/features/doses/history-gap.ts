/** Por que a lista pode estar incompleta (SEG-08). */
export type HistoryGap = 'failed' | 'unconfirmed' | 'unreadable';

interface Answer {
  list: { isConfirmed: boolean; unreadableCount: number } | null;
  hasFailed: boolean;
}

/** `null`: tudo chegou do servidor e pôde ser lido. */
export function gapOf(answers: Answer[]): HistoryGap | null {
  if (answers.some(({ hasFailed }) => hasFailed)) return 'failed';
  if (answers.some(({ list }) => list?.isConfirmed !== true)) return 'unconfirmed';
  return answers.some(({ list }) => (list?.unreadableCount ?? 0) > 0) ? 'unreadable' : null;
}
