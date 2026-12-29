import { ZodError } from 'zod';

import { exceedsTimesPerDay, hasAnyDose } from '@/domain/medication-use';
import { intervalTimes, MAX_TIMES_PER_DAY } from '@/domain/schedule';
import type { LocalDateTime, LocalDay, LocalTime, MedicationInput, Schedule, ScheduleInput } from '@/types/models';

import { parseMedicationInput } from './medication.schema';
import { parseScheduleInput } from './schedule.schema';

/** O que está escrito no formulário. Nada vem preenchido: nome, quantidade e horário são da pessoa (SEG-01). */
export interface MedicationDraft {
  name: string;
  doseLabel: string;
  note: string;
  use: 'fixed' | 'interval' | 'asNeeded' | null;
  /** `id` só separa as linhas na tela. `null`: ainda sem horário. */
  times: { id: number; value: LocalTime | null }[];
  isEveryDay: boolean;
  weekdays: number[];
  intervalHours: number | null;
  firstTime: LocalTime | null;
  startsToday: boolean;
  startDay: LocalDay | null;
  hasEnd: boolean;
  endDay: LocalDay | null;
}

export const EMPTY_DRAFT: MedicationDraft = {
  name: '',
  doseLabel: '',
  note: '',
  use: null,
  times: [{ id: 0, value: null }],
  isEveryDay: true,
  weekdays: [],
  intervalHours: null,
  firstTime: null,
  startsToday: true,
  startDay: null,
  hasEnd: false,
  endDay: null,
};

export type DraftField =
  | 'name' | 'doseLabel' | 'note' | 'use' | 'times' | 'weekdays' | 'intervalHours' | 'firstTime' | 'startDay' | 'endDay';
export type DraftErrors = Partial<Record<DraftField, string>>;

export type DraftResult =
  | { errors: DraftErrors }
  | { errors: null; medication: MedicationInput; schedule: Omit<ScheduleInput, 'medicationId'> };

/** Horários do uso "a cada X horas", para a pessoa conferir antes de salvar. */
export const draftIntervalTimes = ({ firstTime, intervalHours }: MedicationDraft): LocalTime[] | null =>
  firstTime === null || intervalHours === null ? null : intervalTimes(firstTime, intervalHours);

/** O que falta escolher. O formato e os limites ficam com os schemas. */
function findMissing(draft: MedicationDraft, today: LocalDay): DraftErrors {
  const { use, times, isEveryDay, weekdays, intervalHours, firstTime, startsToday, startDay, hasEnd, endDay } = draft;
  const errors: DraftErrors = {};
  if (use === null) errors.use = 'Escolha quando você toma.';
  if (use === 'fixed') {
    if (times.every(({ value }) => value === null)) errors.times = 'Informe pelo menos um horário.';
    else if (times.some(({ value }) => value === null)) errors.times = 'Preencha ou remova o horário vazio.';
    if (!isEveryDay && weekdays.length === 0) errors.weekdays = 'Escolha pelo menos um dia.';
  }
  if (use === 'interval') {
    if (intervalHours === null) errors.intervalHours = 'Escolha o intervalo.';
    if (firstTime === null) errors.firstTime = 'Informe o primeiro horário.';
  }
  if (!startsToday && startDay === null) errors.startDay = 'Informe o dia em que começa.';
  if (!startsToday && startDay !== null && startDay < today) {
    errors.startDay = 'O início não pode ser antes de hoje. Se você já toma este remédio, escolha "Hoje".';
  }
  if (hasEnd && endDay === null) errors.endDay = 'Informe o último dia.';
  return errors;
}

function buildSchedule(draft: MedicationDraft, now: LocalDateTime): Omit<ScheduleInput, 'medicationId'> {
  const { use, times, isEveryDay, weekdays, startsToday, startDay, hasEnd, endDay } = draft;
  const today = now.slice(0, 10);
  const chosenTimes = times.flatMap(({ value }) => (value === null ? [] : [value])).sort();
  return {
    kind: use ?? 'fixed',
    doseLabel: draft.doseLabel.trim(),
    times: use === 'fixed' ? chosenTimes : use === 'interval' ? (draftIntervalTimes(draft) ?? []) : [],
    weekdays: use !== 'fixed' || isEveryDay || weekdays.length === 7 ? null : [...weekdays].sort(),
    intervalHours: use === 'interval' ? draft.intervalHours : null,
    // Começando hoje, só valem os horários que ainda não passaram: os outros apareceriam como "Sem registro".
    effectiveFrom: startsToday || startDay === null || startDay === today ? now : `${startDay}T00:00`,
    endDate: hasEnd ? endDay : null,
  };
}

/** Campo da tela que corresponde a cada campo gravado. */
const FIELD_OF: Record<string, DraftField> = {
  name: 'name', note: 'note', doseLabel: 'doseLabel', effectiveFrom: 'startDay', endDate: 'endDay',
};
/** Só estão na tela nos horários fixos. Nos outros usos, `findMissing` já diz o que falta. */
const FIXED_FIELD_OF: Record<string, DraftField> = { ...FIELD_OF, times: 'times', weekdays: 'weekdays' };

/** Recusas do schema, cada uma no campo dela. */
function collectErrors(errors: DraftErrors, fieldOf: Record<string, DraftField>, parse: () => unknown): void {
  try {
    parse();
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    for (const { path, message } of error.issues) {
      const field = fieldOf[String(path[0])];
      if (field) errors[field] ??= message;
    }
  }
}

/** Confere o formulário e devolve o que gravar. `others` são as agendas dos outros remédios. */
export function readDraft(draft: MedicationDraft, now: LocalDateTime, others: Schedule[]): DraftResult {
  const today = now.slice(0, 10);
  const errors = findMissing(draft, today);
  const note = draft.note.trim();
  const medication: MedicationInput = { name: draft.name.trim(), note: note === '' ? null : note, status: 'active' };
  const schedule = buildSchedule(draft, now);
  // O remédio ainda não existe. Este identificador só serve para a conferência.
  const candidate = { ...schedule, medicationId: 'novo' };
  collectErrors(errors, FIELD_OF, () => parseMedicationInput(medication));
  collectErrors(errors, draft.use === 'fixed' ? FIXED_FIELD_OF : FIELD_OF, () => parseScheduleInput(candidate));

  if (Object.keys(errors).length === 0 && draft.use !== 'asNeeded') {
    const version: Schedule = { ...candidate, id: 'nova', createdAt: new Date() };
    if (!hasAnyDose(version)) errors.endDay = 'Nenhuma dose cabe nesse período. Confira os horários, os dias e o fim.';
    else if (exceedsTimesPerDay([...others, version], today)) {
      const field = draft.use === 'interval' ? 'firstTime' : 'times';
      errors[field] = `Com este remédio, um dia passaria de ${MAX_TIMES_PER_DAY} horários diferentes, o máximo do app.`;
    }
  }
  return Object.keys(errors).length > 0 ? { errors } : { errors: null, medication, schedule };
}
