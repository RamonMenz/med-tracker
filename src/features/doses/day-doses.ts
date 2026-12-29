import { takenAtLocal } from '@/domain/dose-record';
import { type DoseState, doseState } from '@/domain/dose-state';
import { describeDelay } from '@/domain/dose-timing';
import { expectedDoses, groupBy, instantOf } from '@/domain/schedule';
import type { MedicationsList } from '@/features/medications/medications.repo';
import type { Listed } from '@/features/offline/listen-to-collection';
import { formatDay } from '@/lib/calendar';
import type { Dose, ExpectedDose, LocalDateTime, LocalDay, LocalTime } from '@/types/models';

import type { DosesList } from './doses.repo';

/**
 * O que a falta de um registro quer dizer. Só com `complete` ela é "Sem registro" (SEG-08).
 * `loading`: nada chegou ainda. `device`: é o que este aparelho tem; o servidor não respondeu.
 * `partial`: um registro não pôde ser lido, ou o servidor recusou a leitura.
 */
export type RecordsKnowledge = 'complete' | 'loading' | 'device' | 'partial';

export function knowledgeOf({ list, hasFailed }: { list: DosesList | null; hasFailed: boolean }): RecordsKnowledge {
  if (hasFailed || (list !== null && list.unreadableCount > 0)) return 'partial';
  if (list === null) return 'loading';
  return list.isConfirmed ? 'complete' : 'device';
}

export interface DayDose {
  id: string;
  medicationName: string;
  doseLabel: string;
  state: DoseState;
  /** Situação em texto. */
  description: string;
  /** "2 h 12 min depois do horário", quando a diferença importa. */
  delay: string | null;
  note: string | null;
  isPending: boolean;
  /** A hora passou, e não há registro à vista, confirmado ou não (SEG-04). */
  isPastUnrecorded: boolean;
  /** A dose prevista, para registrar. `null`: já tem registro, ou os registros ainda não chegaram. */
  recordable: ExpectedDose | null;
}

export interface DaySlot {
  slotTime: LocalTime;
  doses: DayDose[];
}

export interface DayInput {
  medications: MedicationsList;
  /** `null` até o aparelho ou o servidor responder. */
  records: Listed<Dose>[] | null;
  knowledge: RecordsKnowledge;
  day: LocalDay;
  now: LocalDateTime;
  timeZone: string;
}

function describeRecord(record: Dose): string {
  const [day, time] = takenAtLocal(record)?.split('T') ?? [];
  if (day === undefined) return 'Pulada';
  return day === record.day ? `Tomada às ${time}` : `Tomada em ${formatDay(day)} às ${time}`;
}

/** Os registros de remédios "se necessário" feitos num dia, na ordem em que foram tomados. */
export function dayAsNeeded({ medications, records, day }: Pick<DayInput, 'medications' | 'records' | 'day'>): DayDose[] {
  const known = new Set(medications.medications.map(({ id }) => id));
  return (records ?? [])
    .filter((record) => record.slotTime === null && record.day === day && known.has(record.medicationId))
    .sort((a, b) => (a.takenAt?.getTime() ?? 0) - (b.takenAt?.getTime() ?? 0) || (a.id < b.id ? -1 : 1))
    .map((record) => {
      const { id, medicationName, doseLabel, status, note, isPending } = record;
      return { id, medicationName, doseLabel, state: status, description: describeRecord(record), delay: null, note, isPending, isPastUnrecorded: false, recordable: null };
    });
}

function describeMissing(state: DoseState, knowledge: RecordsKnowledge, isPast: boolean): string {
  if (state === 'expected') return 'Prevista';
  if (state === 'unrecorded') return 'Sem registro';
  if (knowledge === 'loading') return 'Carregando o registro…';
  if (knowledge === 'partial') return 'Situação desconhecida';
  return isPast ? 'Sem registro neste aparelho' : 'Prevista, sem registro neste aparelho';
}

/**
 * As doses de um dia por horário: as que a agenda prevê e as registradas, mesmo que o horário tenha saído da agenda
 * depois. O registro mostra o nome e a quantidade que tinha (RF-16).
 */
export function dayDoses({ medications, records, knowledge, day, now, timeZone }: DayInput): DaySlot[] {
  const nameOf = new Map(medications.medications.map(({ id, name }) => [id, name]));
  const nowInstant = instantOf(...(now.split('T') as [LocalDay, LocalTime]), timeZone);
  // Um remédio sendo apagado some da lista antes dos registros dele.
  const ownRecords = (records ?? []).filter((record) => record.day === day && nameOf.has(record.medicationId));
  const recordOf = new Map(ownRecords.map((record) => [record.id, record]));

  const missing = expectedDoses(medications.schedules, day, timeZone).flatMap((dose) => {
    const medicationName = nameOf.get(dose.medicationId);
    // Agenda sem remédio legível: a lista de remédios avisa que está incompleta.
    if (medicationName === undefined || recordOf.has(dose.id)) return [];
    const state = doseState(dose, undefined, nowInstant, knowledge === 'complete');
    const isPast = dose.scheduledFor < nowInstant;
    const isLoading = knowledge === 'loading';
    return {
      ...dose, medicationName, state, description: describeMissing(state, knowledge, isPast), delay: null, note: null, isPending: false,
      isPastUnrecorded: isPast && !isLoading, recordable: isLoading ? null : dose,
    };
  });
  const recorded = ownRecords.flatMap((record) => {
    const { slotTime, scheduledFor, takenAt } = record;
    const delay = scheduledFor === null || takenAt === null ? null : describeDelay(scheduledFor, takenAt);
    // "Se necessário" não tem horário: fica no grupo próprio.
    return slotTime === null ? [] : { ...record, slotTime, state: record.status, description: describeRecord(record), delay, isPastUnrecorded: false, recordable: null };
  });

  return [...groupBy([...missing, ...recorded], ({ slotTime }) => slotTime)]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([slotTime, doses]) => ({
      slotTime,
      doses: doses
        .map(({ id, medicationName, doseLabel, state, description, delay, note, isPending, isPastUnrecorded, recordable }) => ({
          id, medicationName, doseLabel, state, description, delay, note, isPending, isPastUnrecorded, recordable,
        }))
        .sort((a, b) => a.medicationName.localeCompare(b.medicationName, 'pt-BR') || (a.id < b.id ? -1 : 1)),
    }));
}

export const countUnrecorded = (slots: DaySlot[]): number =>
  slots.flatMap(({ doses }) => doses).filter(({ state }) => state === 'unrecorded').length;
