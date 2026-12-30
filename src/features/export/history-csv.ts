import { DateTime } from 'luxon';

import { takenAtLocal } from '@/domain/dose-record';
import type { DayDose } from '@/features/doses/day-doses';
import { daysOfPart, type HistoryPart, withRecent } from '@/features/doses/history-days';
import type { DosesList } from '@/features/doses/doses.repo';
import type { Doses } from '@/features/doses/listen-when-ready';
import type { MedicationsList } from '@/features/medications/medications.repo';
import type { Listed } from '@/features/offline/listen-to-collection';
import { formatDay } from '@/lib/calendar';
import { freeText, toCsv } from '@/lib/csv';
import type { Dose, LocalDateTime, LocalDay } from '@/types/models';

const COLUMNS = ['data', 'horario_previsto', 'remedio', 'quantidade', 'situacao', 'hora_registrada', 'observacao', 'enviada_em'];

const NOTHING: DosesList = { items: [], isConfirmed: false, unreadableCount: 0, isPartial: true };

const describeMoment = (moment: LocalDateTime) => `${formatDay(moment.slice(0, 10))} ${moment.slice(11)}`;

function rowOf(day: LocalDay, slot: string, dose: DayDose, record: Listed<Dose> | undefined): string[] {
  const takenAt = record === undefined ? null : takenAtLocal(record);
  const situation = record === undefined ? dose.description : record.status === 'taken' ? 'Tomada' : 'Pulada';
  const sentAt = record === undefined ? '' : record.isPending ? 'pendente' : DateTime.fromJSDate(record.createdAt).toFormat('dd/MM/yyyy HH:mm');
  return [
    formatDay(day), slot, freeText(dose.medicationName), freeText(dose.doseLabel), situation,
    takenAt === null ? '' : describeMoment(takenAt), freeText(dose.note ?? ''), sentAt,
  ];
}

export interface HistoryToExport {
  /** Da mais nova para a mais antiga, com a resposta de cada uma. */
  parts: (HistoryPart & Doses)[];
  /** O que o aparelho guarda dos últimos dias. */
  recent: DosesList | null;
  medications: MedicationsList;
  now: LocalDateTime;
  timeZone: string;
}

/** As mesmas doses que o Histórico mostra, da mais antiga para a mais nova. `null`: nenhuma. */
export function historyToCsv({ parts, recent, medications, now, timeZone }: HistoryToExport): string | null {
  const rows = [...parts].reverse().flatMap(({ from, to, list: received, hasFailed }) => {
    const isInside = ({ day }: Dose) => (from === null || day >= from) && (to === null || day <= to);
    const list = withRecent(received ?? NOTHING, recent && { ...recent, items: recent.items.filter(isInside) });
    const recordOf = new Map(list.items.map((record) => [record.id, record]));
    return daysOfPart({ part: { from, to }, list, hasFailed, medications, now, timeZone })
      .reverse()
      .flatMap(({ day, slots, asNeeded }) => [
        ...slots.flatMap(({ slotTime, doses }) => doses.map((dose) => rowOf(day, slotTime, dose, recordOf.get(dose.id)))),
        ...asNeeded.map((dose) => rowOf(day, 'se necessário', dose, recordOf.get(dose.id))),
      ]);
  });
  return rows.length === 0 ? null : toCsv([COLUMNS, ...rows]);
}
