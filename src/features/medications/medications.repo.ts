import { collection, doc, onSnapshot, type QuerySnapshot, type Unsubscribe } from 'firebase/firestore';

import { type CopiedDocument, readConfirmedCopy, writeConfirmedCopy } from '@/features/offline/confirmed-copy';
import { type DocumentWrite, saveWrites } from '@/features/offline/unsent-writes';
import { medicationsCollectionPath, schedulesCollectionPath } from '@/lib/firestore-paths';
import { logError } from '@/lib/logger';
import { currentFirestore } from '@/services/firebase';
import type { Medication, Schedule, ScheduleInput } from '@/types/models';

import { parseMedication, parseMedicationInput } from './medication.schema';
import { parseSchedule, parseScheduleInput } from './schedule.schema';

/** `isPending`: ainda não chegou ao servidor. */
export type Listed<Item> = Item & { isPending: boolean };

export interface MedicationsList {
  medications: Listed<Medication>[];
  /** Todas as versões da agenda, de todos os remédios. */
  schedules: Listed<Schedule>[];
  /** `false`: é o que este aparelho tem guardado; o servidor ainda não respondeu. */
  isConfirmed: boolean;
  /** Documentos que esta versão do app não sabe ler. */
  unreadableCount: number;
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
  const writes: DocumentWrite[] = schedules.map((schedule) => ({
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

interface CollectionList<Item> {
  items: Listed<Item>[];
  isConfirmed: boolean;
  unreadableCount: number;
}

function listenToCollection<Item extends { id: string }>(
  uid: string,
  name: 'medications' | 'schedules',
  parse: (id: string, value: unknown) => Item,
  onList: (list: CollectionList<Item>) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = name === 'medications' ? medicationsCollectionPath(uid) : schedulesCollectionPath(uid);
  /** `undefined` enquanto o aparelho não responde. */
  let copy: CopiedDocument[] | null | undefined;
  let snapshot: QuerySnapshot | null = null;
  let isConfirmed = false;
  let isActive = true;
  let lastSaved = '';

  const publish = () => {
    // Sem cópia e sem nada do SDK, não dá para dizer que a lista está vazia.
    if (!isConfirmed && (copy === undefined || (copy === null && snapshot === null))) return;
    const documents = new Map<string, { fields: object; isPending: boolean }>();
    // Depois da primeira resposta do servidor, o SDK tem tudo na memória, e a cópia não vale mais.
    if (!isConfirmed) for (const fields of copy ?? []) documents.set(fields.id, { fields, isPending: false });
    for (const document of snapshot?.docs ?? []) {
      // Sem a estimativa, a data do servidor seria `null` até a confirmação, e o registro sumiria da tela.
      const fields = { ...documents.get(document.id)?.fields, ...document.data({ serverTimestamps: 'estimate' }) };
      documents.set(document.id, { fields, isPending: document.metadata.hasPendingWrites });
    }

    let unreadableCount = 0;
    const items = [...documents].flatMap(([id, { fields, isPending }]) => {
      try {
        return [{ ...parse(id, fields), isPending }];
      } catch (error) {
        logError(`medications.parse.${name}`, error);
        unreadableCount += 1;
        return [];
      }
    });
    onList({ items, isConfirmed, unreadableCount });

    if (snapshot === null || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
    const content = JSON.stringify(items);
    if (content === lastSaved) return;
    lastSaved = content;
    void writeConfirmedCopy(uid, name, items);
  };

  const unsubscribe = onSnapshot(
    collection(currentFirestore(), path),
    { includeMetadataChanges: true },
    (next) => {
      snapshot = next;
      isConfirmed ||= !next.metadata.fromCache;
      publish();
    },
    onError,
  );
  void readConfirmedCopy(uid, name).then((stored) => {
    copy = stored;
    if (isActive && !isConfirmed) publish();
  });
  return () => {
    isActive = false;
    unsubscribe();
  };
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
  let medications: CollectionList<Medication> | null = null;
  let schedules: CollectionList<Schedule> | null = null;

  const publish = () => {
    if (medications === null || schedules === null) return;
    onList({
      medications: medications.items,
      schedules: putPendingLast(schedules.items),
      isConfirmed: medications.isConfirmed && schedules.isConfirmed,
      unreadableCount: medications.unreadableCount + schedules.unreadableCount,
    });
  };
  const stops = [
    listenToCollection(uid, 'medications', parseMedication, (list) => { medications = list; publish(); }, onError),
    listenToCollection(uid, 'schedules', parseSchedule, (list) => { schedules = list; publish(); }, onError),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
