import {
  doc,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { z } from 'zod';

import { parseMedicationInput } from '@/features/medications/medication.schema';
import { parseScheduleInput } from '@/features/medications/schedule.schema';
import { medicationDocPath, scheduleDocPath } from '@/lib/firestore-paths';
import { errorCode, logError } from '@/lib/logger';
import { currentFirestore } from '@/services/firebase';
import type { MedicationInput, ScheduleInput } from '@/types/models';

import { accountDataKey, withAccountStorage } from './account-data.storage';

/**
 * Toda gravação de remédio e agenda passa por aqui. No Android, o SDK só guarda a fila de envio na memória: fechar o
 * app sem internet a perderia. Por isso cada gravação vai antes para o aparelho e só sai de lá quando o servidor
 * confirma. As que sobraram são reenviadas, na mesma ordem e com os mesmos identificadores.
 */

export type DocumentWrite =
  | { collection: 'medications'; id: string; kind: 'create' | 'change'; data: MedicationInput }
  | { collection: 'schedules'; id: string; kind: 'create'; data: ScheduleInput };

/**
 * O que houve com uma gravação recusada. `medicationGone`: o remédio foi apagado em outro aparelho, e ela foi
 * descartada. `kept`: sem motivo conhecido; no Android, fica guardada e é tentada de novo na próxima abertura.
 */
export type Refusal = 'medicationGone' | 'kept';

const COLLECTIONS = {
  medications: { path: medicationDocPath, parse: parseMedicationInput },
  schedules: { path: scheduleDocPath, parse: parseScheduleInput },
};

const storedWritesSchema = z.array(
  z.discriminatedUnion('collection', [
    z.object({
      collection: z.literal('medications'),
      id: z.string().min(1),
      kind: z.enum(['create', 'change']),
      data: z.unknown().transform((data) => parseMedicationInput(data)),
    }),
    z.object({
      collection: z.literal('schedules'),
      id: z.string().min(1),
      kind: z.literal('create'),
      data: z.unknown().transform((data) => parseScheduleInput(data)),
    }),
  ]),
);

interface StoredWrites {
  key: string;
  /** `null`: ilegível. Fica guardada, porque uma versão mais nova do app pode saber lê-la. */
  writes: DocumentWrite[] | null;
}

const keyPrefix = (uid: string) => accountDataKey(uid, 'unsent/');
const sequenceOf = (key: string) => Number(key.slice(key.lastIndexOf('/') + 1));

function parseStored(content: string): DocumentWrite[] | null {
  try {
    return storedWritesSchema.parse(JSON.parse(content));
  } catch (error) {
    logError('offline.parseUnsent', error);
    return null;
  }
}

/** Na ordem em que foram feitas. */
async function readStored(uid: string): Promise<StoredWrites[]> {
  const entries = await withAccountStorage(async (storage) => {
    const keys = (await storage.getAllKeys()).filter((key) => key.startsWith(keyPrefix(uid)));
    return storage.multiGet(keys.sort((a, b) => sequenceOf(a) - sequenceOf(b)));
  });
  return (entries ?? []).flatMap(([key, content]) => (content === null ? [] : [{ key, writes: parseStored(content) }]));
}

let lastSequence = 0;
/** Sempre maior que as anteriores, mesmo se o relógio do aparelho voltar. */
function nextKey(uid: string): string {
  lastSequence = Math.max(Date.now(), lastSequence + 1);
  return `${keyPrefix(uid)}${lastSequence}`;
}

const refusalListeners = new Set<(refusal: Refusal) => void>();

export function watchRefusals(listener: (refusal: Refusal) => void): () => void {
  refusalListeners.add(listener);
  return () => {
    refusalListeners.delete(listener);
  };
}

const forget = (key: string) =>
  withAccountStorage((storage) => storage.removeItem(key)).catch((error: unknown) => logError('offline.forget', error));

/**
 * O documento como está no servidor. Sem internet, espera por ela, como a própria gravação esperaria. Também espera as
 * mudanças locais seguintes, que esconderiam a resposta.
 */
const readFromServer = (reference: DocumentReference): Promise<DocumentSnapshot> =>
  new Promise((resolve, reject) => {
    const stop = onSnapshot(
      reference,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        stop();
        resolve(snapshot);
      },
      reject,
    );
  });

/** Lê o servidor antes de dizer que falhou: a resposta da primeira tentativa pode ter se perdido. */
async function explainRefusal(firestore: Firestore, uid: string, writes: DocumentWrite[]): Promise<Refusal | 'saved'> {
  const read = ({ collection, id }: Pick<DocumentWrite, 'collection' | 'id'>) =>
    readFromServer(doc(firestore, COLLECTIONS[collection].path(uid, id)));

  const created = writes.filter(({ kind }) => kind === 'create');
  if (created.length > 0) {
    // As gravações de um lote entram todas ou nenhuma.
    const snapshots = await Promise.all(created.map(read));
    if (snapshots.every((snapshot) => snapshot.exists())) return 'saved';
  }
  const createdIds = new Set(created.map(({ id }) => id));
  const medicationIds = writes
    .map((write) => (write.collection === 'medications' ? write.id : write.data.medicationId))
    .filter((id) => !createdIds.has(id));
  const medications = await Promise.all(medicationIds.map((id) => read({ collection: 'medications', id })));
  return medications.some((snapshot) => snapshot.get('status') !== 'active') ? 'medicationGone' : 'kept';
}

/** O SDK responde assim quando a instância do banco é encerrada. */
const CLOSED_CODES = ['aborted', 'failed-precondition'];

async function settleRefusal(firestore: Firestore, uid: string, key: string, writes: DocumentWrite[]): Promise<void> {
  const result = await explainRefusal(firestore, uid, writes).catch((error: unknown) => {
    logError('offline.explainRefusal', error);
    return CLOSED_CODES.includes(errorCode(error) ?? '') ? 'closed' : 'kept';
  });
  // A conta saiu durante a leitura. Se ela voltar, a retomada cuida do que ficou guardado.
  if (result === 'closed' || currentFirestore() !== firestore) return;
  if (result !== 'kept') await forget(key);
  if (result !== 'saved') for (const listener of refusalListeners) listener(result);
}

/** Cada envio e a instância do banco dele: os de uma instância encerrada nunca terminam. */
const inFlight = new Map<Promise<void>, Firestore>();

/** Termina quando o que já teve resposta do servidor também saiu do aparelho. */
export async function settleAnsweredWrites(): Promise<void> {
  const firestore = currentFirestore();
  await Promise.all([...inFlight].flatMap(([settled, owner]) => (owner === firestore ? [settled] : [])));
}

/** Entrega ao SDK, que mostra a mudança na hora e a envia quando houver internet. */
function send(firestore: Firestore, uid: string, key: string, writes: DocumentWrite[]): void {
  const batch = writeBatch(firestore);
  for (const { collection, id, kind, data } of writes) {
    const reference = doc(firestore, COLLECTIONS[collection].path(uid, id));
    const now = serverTimestamp();
    if (kind === 'create') batch.set(reference, { ...data, createdAt: now, ...(collection === 'medications' && { updatedAt: now }) });
    // Mescla em vez de atualizar: depois de reabrir sem internet, o SDK ainda não conhece o documento.
    else batch.set(reference, { ...data, updatedAt: now }, { merge: true });
  }
  const settled = batch
    .commit()
    .then(
      () => forget(key),
      (error: unknown) => {
        logError('offline.send', error);
        return settleRefusal(firestore, uid, key, writes);
      },
    )
    .then(() => void inFlight.delete(settled));
  inFlight.set(settled, firestore);
}

async function resume(firestore: Firestore, uid: string): Promise<void> {
  try {
    const stored = await readStored(uid);
    lastSequence = Math.max(lastSequence, ...stored.map(({ key }) => sequenceOf(key)));
    if (currentFirestore() !== firestore) return;
    for (const { key, writes } of stored) if (writes !== null) send(firestore, uid, key, writes);
  } catch (error) {
    logError('offline.resume', error);
  }
}

const resumed = new WeakMap<Firestore, Promise<void>>();

/**
 * Reenvia o que ficou guardado. Uma vez por instância do banco: entrar de novo na conta abre outra, sem a fila da
 * anterior. Nunca falha.
 */
export function resumeUnsentWrites(uid: string): Promise<void> {
  const firestore = currentFirestore();
  const resuming = resumed.get(firestore) ?? resume(firestore, uid);
  resumed.set(firestore, resuming);
  return resuming;
}

let lastSave: Promise<unknown> = Promise.resolve();

/**
 * Termina com a gravação guardada e na fila de envio, com ou sem internet; a tela já a mostra. Se o servidor a
 * recusar depois, `watchRefusals` avisa.
 */
export function saveWrites(uid: string, writes: DocumentWrite[]): Promise<void> {
  const firestore = currentFirestore();
  const save = lastSave.then(async () => {
    // Uma gravação nova nunca passa à frente de uma antiga, que a desfaria.
    await resumeUnsentWrites(uid);
    if (currentFirestore() !== firestore) throw new Error('A conta saiu antes de gravar.');
    const key = nextKey(uid);
    await withAccountStorage((storage) => storage.setItem(key, JSON.stringify(writes))).catch((error: unknown) =>
      // Sem espaço no aparelho, ainda vale enviar.
      logError('offline.store', error),
    );
    send(firestore, uid, key, writes);
  });
  lastSave = save.catch(() => undefined);
  return save;
}

/** De que tipo é o que está guardado sem confirmação. `null`: nada. Lista vazia: há algo ilegível. */
export async function readUnsentCollections(uid: string): Promise<DocumentWrite['collection'][] | null> {
  const stored = await readStored(uid);
  if (stored.length === 0) return null;
  return [...new Set(stored.flatMap(({ writes }) => writes ?? []).map(({ collection }) => collection))];
}
