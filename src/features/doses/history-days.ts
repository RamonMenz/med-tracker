import { addDays, groupBy } from '@/domain/schedule';
import type { MedicationsList } from '@/features/medications/medications.repo';
import type { LocalDateTime, LocalDay } from '@/types/models';

import { dayAsNeeded, type DayDose, dayDoses, type DayInput, type DaySlot, knowledgeOf } from './day-doses';
import type { DosesList } from './doses.repo';

export const PART_DAYS = 30;

/** Um pedaço do Histórico. `to: null` é o mais recente; `from: null`, tudo o que houver antes. */
export interface HistoryPart {
  from: LocalDay | null;
  to: LocalDay | null;
}

export interface HistoryDay {
  day: LocalDay;
  slots: DaySlot[];
  asNeeded: DayDose[];
}

/** O dia em que a primeira agenda começou. `null`: não há agenda. */
export const firstDayOf = ({ schedules }: MedicationsList): LocalDay | null =>
  schedules.reduce<LocalDay | null>((first, { effectiveFrom }) => {
    const day = effectiveFrom.slice(0, 10);
    return first === null || day < first ? day : first;
  }, null);

/** Só um remédio e a agenda dele: as partes também vão só até o começo dela. */
export const onlyMedication = (list: MedicationsList, id: string): MedicationsList => ({
  ...list,
  medications: list.medications.filter((medication) => medication.id === id),
  schedules: list.schedules.filter(({ medicationId }) => medicationId === id),
});

export const newestPart = (today: LocalDay): HistoryPart => ({ from: addDays(today, 1 - PART_DAYS), to: null });

/**
 * O pedaço logo antes de `last`. Antes da primeira agenda, só pode haver algum registro com o dia corrigido: vem tudo de
 * uma vez. `null`: não há mais, ou ainda não dá para saber. Sem a resposta do servidor, a primeira agenda pode ser
 * outra, e "tudo de uma vez" seria o histórico inteiro.
 */
export function partBefore({ from }: HistoryPart, medications: MedicationsList): HistoryPart | null {
  if (from === null) return null;
  const to = addDays(from, -1);
  const firstDay = firstDayOf(medications);
  if (firstDay !== null && firstDay <= to) return { from: addDays(from, -PART_DAYS), to };
  return medications.isConfirmed ? { from: null, to } : null;
}

/**
 * A parte mais recente com o que o aparelho tem guardado dos últimos dias. Sem o servidor, no Android, só essa cópia
 * tem os registros, e Hoje os mostra: o Histórico não pode dizer que faltam.
 */
export function withRecent(list: DosesList, recent: DosesList | null): DosesList {
  if (list.isConfirmed || recent === null) return list;
  const known = new Set(list.items.map(({ id }) => id));
  return { ...list, items: [...list.items, ...recent.items.filter(({ id }) => !known.has(id))] };
}

/** O que cada dia mostrou da última vez. */
export type ShownDays = Map<LocalDay, { input: DayInput; shown: HistoryDay }>;

const isSameInput = (a: DayInput, b: DayInput): boolean =>
  a.medications === b.medications && a.knowledge === b.knowledge && a.now === b.now && a.timeZone === b.timeZone &&
  a.records?.length === b.records?.length && (a.records ?? []).every((record, index) => record === b.records?.[index]);

function showDay(input: DayInput): HistoryDay {
  const slots = dayDoses(input)
    // O que ainda não chegou fica em Hoje.
    .map(({ slotTime, doses }) => ({ slotTime, doses: doses.filter(({ recordable, isPastUnrecorded }) => recordable === null || isPastUnrecorded) }))
    .filter(({ doses }) => doses.length > 0);
  return { day: input.day, slots, asNeeded: dayAsNeeded(input) };
}

interface PartInput {
  part: HistoryPart;
  list: DosesList;
  hasFailed: boolean;
  medications: MedicationsList;
  now: LocalDateTime;
  timeZone: string;
}

/**
 * Do dia mais novo para o mais antigo, só os que têm dose que já passou ou registro. Com `shownDays`, um dia em que nada
 * mudou é o mesmo objeto de antes: refazer e redesenhar um ano a cada dose salva travaria a tela.
 */
export function daysOfPart({ part, list, hasFailed, medications, now, timeZone }: PartInput, shownDays: ShownDays = new Map()): HistoryDay[] {
  const today = now.slice(0, 10);
  // Antes da primeira agenda só pode haver registros: um período que começa muito antes não é percorrido dia a dia.
  const firstDay = firstDayOf(medications);
  const start = part.from !== null && firstDay !== null && part.from > firstDay ? part.from : firstDay;
  const recordsOf = groupBy(list.items, ({ day }) => day);
  const days = new Set(recordsOf.keys());
  if (start !== null) {
    for (let day = start; day <= (part.to ?? today); day = addDays(day, 1)) days.add(day);
  }

  const knowledge = knowledgeOf({ list, hasFailed });
  return [...days]
    .sort((a, b) => (a < b ? 1 : -1))
    .map((day) => {
      // Num dia que já acabou, a hora não muda nada.
      const input = { medications, records: recordsOf.get(day) ?? [], knowledge, day, now: day < today ? `${today}T00:00` : now, timeZone };
      const last = shownDays.get(day);
      if (last && isSameInput(last.input, input)) return last.shown;
      const shown = showDay(input);
      shownDays.set(day, { input, shown });
      return shown;
    })
    .filter(({ slots, asNeeded }) => slots.length > 0 || asNeeded.length > 0);
}
