import type { Dose, ExpectedDose } from '@/types/models';

/** `unrecorded` quer dizer que nada foi informado, não que a dose não foi tomada. */
export type DoseState = 'taken' | 'skipped' | 'unrecorded' | 'expected' | 'unknown';

/**
 * Situação de uma dose prevista. Com registros ainda carregando ou incompletos, a falta de um deles
 * não prova nada: a situação é `unknown`, mesmo antes da hora.
 */
export function doseState(
  { scheduledFor }: Pick<ExpectedDose, 'scheduledFor'>,
  record: Pick<Dose, 'status'> | undefined,
  now: Date,
  isComplete: boolean,
): DoseState {
  if (record) return record.status;
  if (!isComplete) return 'unknown';
  return scheduledFor.getTime() < now.getTime() ? 'unrecorded' : 'expected';
}
