import { addDays } from '@/domain/schedule';
import { type HistoryPart, newestPart, PART_DAYS, partBefore } from '@/features/doses/history-days';
import type { MedicationsList } from '@/features/medications/medications.repo';
import type { LocalDay } from '@/types/models';

export type PeriodKind = 'last7' | 'last30' | 'all' | 'custom';

export interface PeriodDraft {
  kind: PeriodKind;
  /** Os dois só valem em `custom`. */
  firstDay: LocalDay | null;
  lastDay: LocalDay | null;
}

export type PeriodErrors = { firstDay?: string; lastDay?: string };

export function periodErrors({ kind, firstDay, lastDay }: PeriodDraft, today: LocalDay): PeriodErrors {
  if (kind !== 'custom') return {};
  const errors: PeriodErrors = {};
  if (firstDay === null) errors.firstDay = 'Escolha o primeiro dia.';
  else if (firstDay > today) errors.firstDay = 'O primeiro dia não pode ser depois de hoje.';
  if (lastDay === null) errors.lastDay = 'Escolha o último dia.';
  else if (lastDay > today) errors.lastDay = 'O último dia não pode ser depois de hoje.';
  else if (firstDay !== null && lastDay < firstDay) errors.lastDay = 'O último dia não pode ser antes do primeiro.';
  return errors;
}

/** O período escolhido, com os dois dias incluídos. Hoje conta como um dos 7 ou dos 30. */
export function periodOf({ kind, firstDay, lastDay }: PeriodDraft, today: LocalDay): HistoryPart {
  if (kind === 'last7') return { from: addDays(today, -6), to: null };
  if (kind === 'last30') return newestPart(today);
  if (kind === 'all') return { from: null, to: null };
  return { from: firstDay, to: lastDay };
}

export const fileNameOf = ({ from, to }: HistoryPart, today: LocalDay): string =>
  from === null ? `doses-${today}.csv` : `doses-${from}_a_${to ?? today}.csv`;

/** As partes que cobrem o período inteiro, da mais nova para a mais antiga, como no Histórico (data-model §6). */
export function partsOf(period: HistoryPart, medications: MedicationsList, today: LocalDay): HistoryPart[] {
  const parts: HistoryPart[] = [];
  let part: HistoryPart | null = { from: addDays(period.to ?? today, 1 - PART_DAYS), to: period.to };
  while (part !== null) {
    if (period.from !== null && (part.from === null || part.from <= period.from)) return [...parts, { ...part, from: period.from }];
    parts.push(part);
    // Aqui, "tudo de uma vez" antes da primeira agenda é o que se quer, com ou sem a resposta do servidor.
    part = partBefore(part, { ...medications, isConfirmed: true });
  }
  return parts;
}
