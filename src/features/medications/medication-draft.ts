import { ZodError } from 'zod';

import { exceedsTimesPerDay, hasAnyDose } from '@/domain/medication-use';
import { intervalTimes, MAX_TIMES_PER_DAY, nextDays } from '@/domain/schedule';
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
  /** Só na mudança de uma agenda em uso, quando ela criaria mais uma dose hoje (RF-15). `null`: ainda sem escolha. */
  changeStart: 'now' | 'tomorrow' | null;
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
  changeStart: null,
};

export type DraftField =
  | 'name' | 'doseLabel' | 'note' | 'use' | 'times' | 'weekdays' | 'intervalHours' | 'firstTime' | 'startDay' | 'endDay'
  | 'changeStart';
export type DraftErrors = Partial<Record<DraftField, string>>;

type DraftSchedule = Omit<ScheduleInput, 'medicationId'>;

export type DraftResult = { errors: DraftErrors } | { errors: null; medication: MedicationInput; schedule: DraftSchedule };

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

const tomorrowOf = (today: LocalDay) => nextDays(today, 2)[1] as LocalDay;

function buildSchedule(draft: MedicationDraft, now: LocalDateTime): DraftSchedule {
  const { use, times, isEveryDay, weekdays, startsToday, startDay, hasEnd, endDay } = draft;
  const today = now.slice(0, 10);
  const isFromNow = startsToday || startDay === null || startDay === today;
  const chosenTimes = times.flatMap(({ value }) => (value === null ? [] : [value])).sort();
  return {
    kind: use ?? 'fixed',
    doseLabel: draft.doseLabel.trim(),
    times: use === 'fixed' ? chosenTimes : use === 'interval' ? (draftIntervalTimes(draft) ?? []) : [],
    weekdays: use !== 'fixed' || isEveryDay || weekdays.length === 7 ? null : [...weekdays].sort(),
    intervalHours: use === 'interval' ? draft.intervalHours : null,
    // Começando hoje, só valem os horários que ainda não passaram: os outros apareceriam como "Sem registro".
    effectiveFrom: draft.changeStart === 'tomorrow' ? `${tomorrowOf(today)}T00:00` : isFromNow ? now : `${startDay}T00:00`,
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

/** Nome e observação, sem espaços sobrando. */
export function readText({ name, note }: MedicationDraft): { errors: DraftErrors; medication: MedicationInput } {
  const trimmedNote = note.trim();
  const medication: MedicationInput = { name: name.trim(), note: trimmedNote === '' ? null : trimmedNote, status: 'active' };
  const errors: DraftErrors = {};
  collectErrors(errors, FIELD_OF, () => parseMedicationInput(medication));
  return { errors, medication };
}

/** A agenda como está no formulário, conferida campo a campo. */
export function readSchedule(draft: MedicationDraft, now: LocalDateTime): { errors: DraftErrors; schedule: DraftSchedule } {
  const errors = findMissing(draft, now.slice(0, 10));
  const schedule = buildSchedule(draft, now);
  collectErrors(errors, draft.use === 'fixed' ? FIXED_FIELD_OF : FIELD_OF, () => parseScheduleInput({ ...schedule, medicationId: CANDIDATE }));
  return { errors, schedule };
}

/** Só serve para a conferência: o remédio pode ainda não existir. */
const CANDIDATE = 'novo';

/** O que só se vê com a agenda completa: se há alguma dose e se cabe no limite do dia. `others` são as dos outros remédios. */
export function checkPlan(schedule: DraftSchedule, now: LocalDateTime, others: Schedule[]): DraftErrors {
  if (schedule.kind === 'asNeeded') return {};
  const version: Schedule = { ...schedule, medicationId: CANDIDATE, id: 'nova', createdAt: new Date() };
  if (!hasAnyDose(version)) return { endDay: 'Nenhuma dose cabe nesse período. Confira os horários, os dias e o fim.' };
  if (!exceedsTimesPerDay([...others, version], now.slice(0, 10))) return {};
  return {
    [schedule.kind === 'interval' ? 'firstTime' : 'times']:
      `Com este remédio, um dia passaria de ${MAX_TIMES_PER_DAY} horários diferentes, o máximo do app.`,
  };
}

export const hasErrors = (errors: DraftErrors) => Object.keys(errors).length > 0;

/** Confere o cadastro de um remédio e devolve o que gravar. */
export function readDraft(draft: MedicationDraft, now: LocalDateTime, others: Schedule[]): DraftResult {
  const text = readText(draft);
  const { errors: scheduleErrors, schedule } = readSchedule(draft, now);
  const errors = { ...text.errors, ...scheduleErrors };
  if (!hasErrors(errors)) Object.assign(errors, checkPlan(schedule, now, others));
  return hasErrors(errors) ? { errors } : { errors: null, medication: text.medication, schedule };
}
