import { DateTime } from 'luxon';

import type { DoseInput, ExpectedDose } from '@/types/models';

/** O que a pessoa informa sobre uma dose. */
export type DoseOutcome = { status: 'taken'; takenAt: Date; note: string | null } | { status: 'skipped'; note: string | null };

const outcomeFields = (outcome: DoseOutcome): Pick<DoseInput, 'status' | 'takenAt' | 'note'> => ({
  status: outcome.status,
  takenAt: outcome.status === 'taken' ? outcome.takenAt : null,
  note: outcome.note,
});

const localDay = (moment: Date, timeZone: string) => DateTime.fromJSDate(moment, { zone: timeZone }).toFormat('yyyy-MM-dd');

/** Registro de uma dose prevista. O identificador é o dela: registrar de novo chega ao mesmo documento. */
export function recordOf(expected: ExpectedDose, medicationName: string, timeZone: string, outcome: DoseOutcome): DoseInput {
  const { id, medicationId, doseLabel, day, slotTime, scheduledFor } = expected;
  return { id, medicationId, medicationName, doseLabel, day, slotTime, scheduledFor, timeZone, ...outcomeFields(outcome) };
}

type TakenOutcome = Extract<DoseOutcome, { status: 'taken' }>;

/** Registro de um remédio "se necessário": o dia é o da hora informada. */
export function asNeededRecordOf(
  dose: Pick<DoseInput, 'id' | 'medicationId' | 'medicationName' | 'doseLabel' | 'timeZone'>,
  outcome: TakenOutcome,
): DoseInput {
  const { id, medicationId, medicationName, doseLabel, timeZone } = dose;
  const day = localDay(outcome.takenAt, timeZone);
  return { id, medicationId, medicationName, doseLabel, day, slotTime: null, scheduledFor: null, timeZone, ...outcomeFields(outcome) };
}

/** O mesmo registro com outra situação, hora ou observação. */
export function correctedRecord(dose: DoseInput, outcome: DoseOutcome): DoseInput {
  if (dose.slotTime === null && outcome.status === 'taken') return asNeededRecordOf(dose, outcome);
  const { id, medicationId, medicationName, doseLabel, day, slotTime, scheduledFor, timeZone } = dose;
  return { id, medicationId, medicationName, doseLabel, day, slotTime, scheduledFor, timeZone, ...outcomeFields(outcome) };
}
