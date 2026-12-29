import { type MedicationUse, medicationUse } from '@/domain/medication-use';
import { lastDecided } from '@/domain/schedule';
import { addsDoseToday, nextDosesWith, versionsToSave } from '@/domain/schedule-change';
import { formatDay } from '@/lib/calendar';
import { listOf } from '@/lib/list-of';
import type { LocalDateTime, Medication, Schedule } from '@/types/models';

import {
  checkPlan, type DraftErrors, EMPTY_DRAFT, hasErrors, type MedicationDraft, readSchedule, readText,
} from './medication-draft';
import type { MedicationChanges } from './medications.repo';

/** O remédio como estava quando a tela abriu. */
export interface OpenedMedication {
  medication: Medication;
  stage: MedicationUse['stage'];
  /** A última agenda que a pessoa decidiu, mesmo que só comece amanhã. `null`: nenhuma legível. */
  schedule: Schedule | null;
  draft: MedicationDraft;
}

function draftSchedule(schedule: Schedule, stage: MedicationUse['stage']): Partial<MedicationDraft> {
  const { kind, doseLabel, times, weekdays, intervalHours, effectiveFrom, endDate } = schedule;
  const isOver = stage === 'ended';
  return {
    doseLabel,
    use: kind === 'stopped' ? null : kind,
    ...(kind === 'fixed' ? { times: times.map((value, id) => ({ id, value })) } : {}),
    isEveryDay: weekdays === null,
    weekdays: weekdays ?? [],
    intervalHours,
    firstTime: kind === 'interval' ? (times[0] ?? null) : null,
    startsToday: stage !== 'upcoming',
    startDay: stage === 'upcoming' ? effectiveFrom.slice(0, 10) : null,
    // Ao retomar, o fim antigo já passou.
    hasEnd: endDate !== null && !isOver,
    endDay: isOver ? null : endDate,
  };
}

export function openMedication(medication: Medication, versions: Schedule[], now: LocalDateTime): OpenedMedication {
  const { stage } = medicationUse(versions, now);
  const schedule = lastDecided(versions.filter(({ kind }) => kind !== 'stopped'));
  const text = { name: medication.name, note: medication.note ?? '' };
  return { medication, stage, schedule, draft: { ...EMPTY_DRAFT, ...text, ...(schedule ? draftSchedule(schedule, stage) : {}) } };
}

const demandOf = ({ kind, doseLabel, times, weekdays, intervalHours, endDate }: Omit<Schedule, 'id' | 'createdAt' | 'medicationId'>) =>
  JSON.stringify([kind, doseLabel, times, weekdays, intervalHours, endDate]);

export type ChangesResult = { errors: DraftErrors } | { errors: null; changes: MedicationChanges };

interface ChangesInput {
  opened: OpenedMedication;
  draft: MedicationDraft;
  /** Encerrado, o remédio só ganha agenda nova se a pessoa pedir para retomar. */
  isResuming: boolean;
  now: LocalDateTime;
  /** Todas as agendas da conta. */
  schedules: Schedule[];
  /** Doses deste remédio registradas hoje. */
  recordedDoseIds: ReadonlySet<string>;
}

/** Confere o formulário de mudança e devolve só o que mudou. */
export function readChanges({ opened, draft, isResuming, now, schedules, recordedDoseIds }: ChangesInput): ChangesResult {
  const { medication, stage, schedule: before } = opened;
  const { errors, medication: { name, note } } = readText(draft);
  const isTextChanged = name !== medication.name || note !== medication.note;
  const changes: MedicationChanges = isTextChanged ? { text: { name, note } } : {};
  const editsSchedule = stage === 'inUse' || stage === 'upcoming' || isResuming;
  if (!editsSchedule) return hasErrors(errors) ? { errors } : { errors: null, changes };

  const { errors: scheduleErrors, schedule } = readSchedule(draft, now);
  Object.assign(errors, scheduleErrors);
  if (stage === 'inUse' && draft.hasEnd && draft.endDay !== null && draft.endDay < now.slice(0, 10)) {
    errors.endDay = 'O último dia não pode ser antes de hoje. Para parar agora, use "Encerrar uso".';
  }
  if (hasErrors(errors)) return { errors };

  const isSame =
    !isResuming &&
    before !== null &&
    demandOf(schedule) === demandOf(before) &&
    (stage === 'inUse' || schedule.effectiveFrom === before.effectiveFrom);
  // Corrigir só o nome não pode esbarrar na agenda, como no último dia de um tratamento.
  if (isSame) return { errors: null, changes };

  const isOwn = ({ medicationId }: Schedule) => medicationId === medication.id;
  const versions = schedules.filter(isOwn);
  const version = { ...schedule, medicationId: medication.id };
  Object.assign(errors, checkPlan(schedule, now, schedules.filter((other) => !isOwn(other))));
  if (!hasErrors(errors) && draft.changeStart === null && schedule.effectiveFrom === now && addsDoseToday(versions, version, now, recordedDoseIds)) {
    errors.changeStart = 'Esta mudança cria mais uma dose hoje. Escolha quando ela começa a valer.';
  }
  if (hasErrors(errors)) return { errors };
  return { errors: null, changes: { ...changes, schedules: versionsToSave(versions, version, now) } };
}

/** O que cada escolha da RF-15 muda: as doses que ainda faltam hoje ou, sem nenhuma, as do próximo dia. */
export function describeNextDoses(
  opened: OpenedMedication, draft: MedicationDraft, changeStart: 'now' | 'tomorrow', now: LocalDateTime, schedules: Schedule[],
): string {
  const { schedule } = readSchedule({ ...draft, changeStart }, now);
  const medicationId = opened.medication.id;
  const versions = schedules.filter((version) => version.medicationId === medicationId);
  const next = nextDosesWith(versions, { ...schedule, medicationId }, now);
  if (next === null) return 'Sem próxima dose';
  const times = listOf(next.slotTimes);
  return next.day === now.slice(0, 10) ? `Hoje ainda: ${times}` : `Nada mais hoje. Em ${formatDay(next.day)}: ${times}`;
}
