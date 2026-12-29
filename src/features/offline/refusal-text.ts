import { takenAtLocal } from '@/domain/dose-record';
import { formatDay } from '@/lib/calendar';
import type { Dose, DoseInput } from '@/types/models';

import { KEPT_TEXT } from './kept-text';
import type { Refusal } from './unsent-writes';

/** "Remédio A, 28/12/2026 às 08:00". */
const nameOf = ({ medicationName, day, slotTime }: DoseInput) =>
  `${medicationName}, ${formatDay(day)}${slotTime === null ? '' : ` às ${slotTime}`}`;

/** "tomada em 28/12/2026 às 08:10, com a observação "com água"". */
function describeRecord(dose: Dose): string {
  const { note } = dose;
  const [day, time] = takenAtLocal(dose)?.split('T') ?? [];
  const status = day === undefined ? 'pulada' : `tomada em ${formatDay(day)} às ${time}`;
  return note ? `${status}, com a observação "${note}"` : status;
}

export function refusalText(refusal: Refusal): string {
  const { reason, dose } = refusal;
  switch (reason) {
    case 'medicationGone':
      return dose === null
        ? 'Uma mudança não foi salva, porque o remédio foi apagado em outro aparelho.'
        : `O registro de uma dose não foi salvo, porque o remédio foi apagado em outro aparelho: ${nameOf(dose)}.`;
    case 'doseGone':
      return `Uma correção não foi salva, porque o registro da dose foi apagado em outro aparelho: ${nameOf(dose)}.`;
    case 'otherRecord':
      return `Esta dose já tinha outro registro, e vale o que já estava lá: ${nameOf(dose)}. Ficou como ${describeRecord(refusal.saved)}.`;
    case 'kept':
      return dose === null
        ? `O servidor recusou uma mudança. ${KEPT_TEXT}`
        : `O servidor recusou o registro de uma dose: ${nameOf(dose)}. ${KEPT_TEXT}`;
  }
}
