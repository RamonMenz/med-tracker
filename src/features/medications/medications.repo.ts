import { collection, doc, onSnapshot, type QuerySnapshot, type Unsubscribe } from 'firebase/firestore';

import { type CopiedDocument, readConfirmedCopy, writeConfirmedCopy } from '@/features/offline/confirmed-copy';
import { saveWrites } from '@/features/offline/unsent-writes';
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
      id: newId(schedulesCollectionPath(uid)),
      kind: 'create',
      data: parseScheduleInput({ ...schedule, medicationId: id }),
    },
  ]);
  return id;
}

export async function changeMedication(uid: string, id: string, medication: MedicationText): Promise<void> {
  const data = parseMedicationInput({ ...medication, status: 'active' });
  await saveWrites(uid, [{ collection: 'medications', id, kind: 'change', data }]);
}

/** Mudar, encerrar ou retomar o uso é criar outra versão da agenda. */
export async function addSchedule(uid: string, schedule: ScheduleInput): Promise<void> {
  const data = parseScheduleInput(schedule);
  await saveWrites(uid, [{ collection: 'schedules', id: newId(schedulesCollectionPath(uid)), kind: 'create', data }]);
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
      schedules: schedules.items,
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
