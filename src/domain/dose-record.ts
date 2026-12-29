import { DateTime } from 'luxon';

import type { Dose, DoseInput, ExpectedDose, LocalDateTime } from '@/types/models';

/** O que a pessoa informa sobre uma dose. */
export type DoseOutcome = { status: 'taken'; takenAt: Date; note: string | null } | { status: 'skipped'; note: string | null };

const outcomeFields = (outcome: DoseOutcome): Pick<DoseInput, 'status' | 'takenAt' | 'note'> => ({
  status: outcome.status,
  takenAt: outcome.status === 'taken' ? outcome.takenAt : null,
  note: outcome.note,
});

/** Hora em que a dose foi tomada, no relógio de quem registrou: viajar não muda o que a tela mostra. */
export function takenAtLocal({ takenAt, timeZone }: Pick<Dose, 'takenAt' | 'timeZone'>): LocalDateTime | null {
  if (takenAt === null) return null;
  const moment = DateTime.fromJSDate(takenAt, { zone: timeZone });
  // As rules não conferem se o fuso existe.
  return (moment.isValid ? moment : DateTime.fromJSDate(takenAt)).toFormat("yyyy-MM-dd'T'HH:mm");
}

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
