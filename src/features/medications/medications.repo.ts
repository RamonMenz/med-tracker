import { collection, doc, type Unsubscribe } from 'firebase/firestore';

import { type CollectionList, type Listed, listenToCollection } from '@/features/offline/listen-to-collection';
import { type MedicationWrite, saveWrites } from '@/features/offline/unsent-writes';
import { medicationsCollectionPath, schedulesCollectionPath } from '@/lib/firestore-paths';
import { currentFirestore } from '@/services/firebase';
import type { Medication, Schedule, ScheduleInput } from '@/types/models';

import { parseMedication, parseMedicationInput } from './medication.schema';
import { parseSchedule, parseScheduleInput } from './schedule.schema';

export interface MedicationsList {
  medications: Listed<Medication>[];
  /** Todas as versões da agenda, de todos os remédios. */
  schedules: Listed<Schedule>[];
  /** `false`: é o que este aparelho tem guardado; o servidor ainda não respondeu. */
  isConfirmed: boolean;
  /** Documentos que esta versão do app não sabe ler. */
  unreadableCount: number;
  /** Sem cópia no aparelho nem resposta do servidor: faltam remédios ou agendas. */
  isPartial: boolean;
}

type MedicationText = Pick<Medication, 'name' | 'note'>;

const newId = (path: string) => doc(collection(currentFirestore(), path)).id;

let lastSequence = 0;
/**
 * Em ordem de decisão: é o identificador que desempata versões com a mesma hora. Isso acontece com as gravadas juntas
 * e com as da fila, refeitas todas no mesmo instante quando o app reabre sem internet.
 */
function newScheduleId(uid: string): string {
  lastSequence = Math.max(Date.now(), lastSequence + 1);
  return `${lastSequence.toString(36).padStart(9, '0')}-${newId(schedulesCollectionPath(uid))}`;
}

/** O remédio e a primeira agenda entram juntos: um nunca existe sem a outra. Devolve o identificador do remédio. */
export async function addMedication(
  uid: string,
  medication: MedicationText,
  schedule: Omit<ScheduleInput, 'medicationId'>,
): Promise<string> {
  const id = newId(medicationsCollectionPath(uid));
  await saveWrites(uid, [
    { collection: 'medications', id, kind: 'create', data: parseMedicationInput({ ...medication, status: 'active' }) },
    {
      collection: 'schedules',
      id: newScheduleId(uid),
      kind: 'create',
      data: parseScheduleInput({ ...schedule, medicationId: id }),
    },
  ]);
  return id;
}

export interface MedicationChanges {
  /** Nome e observação, se mudaram. */
  text?: MedicationText;
  /** Mudar, encerrar ou retomar o uso é criar outra versão da agenda. Havendo mais de uma, a última é a que vale. */
  schedules?: Omit<ScheduleInput, 'medicationId'>[];
}

/** Tudo entra junto ou nada entra. */
export async function changeMedication(uid: string, medicationId: string, { text, schedules = [] }: MedicationChanges): Promise<void> {
  const writes: MedicationWrite[] = schedules.map((schedule) => ({
    collection: 'schedules',
    id: newScheduleId(uid),
    kind: 'create',
    data: parseScheduleInput({ ...schedule, medicationId }),
  }));
  if (text) {
    writes.push({ collection: 'medications', id: medicationId, kind: 'change', data: parseMedicationInput({ ...text, status: 'active' }) });
  }
  if (writes.length > 0) await saveWrites(uid, writes);
}

/**
 * Até o servidor confirmar, a hora de uma versão é a do celular, que pode estar atrasado. Sem isto, encerrar o uso sem
 * internet poderia não ter efeito, porque a agenda anterior, com a hora do servidor, pareceria mais nova.
 */
function putPendingLast(schedules: Listed<Schedule>[]): Listed<Schedule>[] {
  const timesOf = (isPending: boolean) => schedules.filter((item) => item.isPending === isPending).map(({ createdAt }) => createdAt.getTime());
  const delay = Math.max(...timesOf(false)) + 1 - Math.min(...timesOf(true));
  // Sem um dos dois grupos, a conta dá menos infinito.
  if (delay <= 0) return schedules;
  return schedules.map((item) => (item.isPending ? { ...item, createdAt: new Date(item.createdAt.getTime() + delay) } : item));
}

/** Todos os remédios e agendas da conta: primeiro o que o aparelho tem guardado, depois o que o servidor disser. */
export function listenToMedications(
  uid: string,
  onList: (list: MedicationsList) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const firestore = currentFirestore();
  let medications: CollectionList<Medication> | null = null;
  let schedules: CollectionList<Schedule> | null = null;

  const publish = () => {
    if (medications === null || schedules === null) return;
    onList({
      medications: medications.items,
      schedules: putPendingLast(schedules.items),
      isConfirmed: medications.isConfirmed && schedules.isConfirmed,
      unreadableCount: medications.unreadableCount + schedules.unreadableCount,
      isPartial: medications.isPartial || schedules.isPartial,
    });
  };
  const stops = [
    listenToCollection(
      { uid, name: 'medications', source: collection(firestore, medicationsCollectionPath(uid)), parse: parseMedication },
      (list) => { medications = list; publish(); },
      onError,
    ),
    listenToCollection(
      { uid, name: 'schedules', source: collection(firestore, schedulesCollectionPath(uid)), parse: parseSchedule },
      (list) => { schedules = list; publish(); },
      onError,
    ),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
