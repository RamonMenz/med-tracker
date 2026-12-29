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

import { parseDose, parseDoseInput } from '@/features/doses/dose.schema';
import { parseMedicationInput } from '@/features/medications/medication.schema';
import { parseScheduleInput } from '@/features/medications/schedule.schema';
import { parseDatedJson } from '@/lib/dated-json';
import { doseDocPath, medicationDocPath, scheduleDocPath } from '@/lib/firestore-paths';
import { errorCode, logError } from '@/lib/logger';
import { currentFirestore } from '@/services/firebase';
import type { Dose, DoseInput, MedicationInput, ScheduleInput } from '@/types/models';

import { accountDataKey, withAccountStorage } from './account-data.storage';
import { deviceStorage } from './device-storage';

/**
 * Toda gravação de remédio, agenda e dose passa por aqui. No Android, o SDK só guarda a fila de envio na memória: fechar o
 * app sem internet a perderia. Por isso cada gravação vai antes para o aparelho e só sai de lá quando o servidor
 * confirma. As que sobraram são reenviadas, na mesma ordem e com os mesmos identificadores.
 */

export type MedicationWrite =
  | { collection: 'medications'; id: string; kind: 'create' | 'change'; data: MedicationInput }
  | { collection: 'schedules'; id: string; kind: 'create'; data: ScheduleInput };

type DoseWrite =
  | { collection: 'doses'; id: string; kind: 'create' | 'change'; data: DoseInput }
  | { collection: 'doses'; id: string; kind: 'delete' };

/** Remédio e agenda podem ir juntos, e entram todos ou nenhum. Cada dose vai sozinha: a recusa de uma não derruba as outras. */
type Writes = MedicationWrite[] | [DoseWrite];

/** O que houve com uma gravação recusada, e a dose que ela trazia, se for o caso. */
export type Refusal =
  /** O remédio foi apagado em outro aparelho, e ela foi descartada. */
  | { reason: 'medicationGone'; dose: DoseInput | null }
  /** Sem motivo conhecido. No Android, fica guardada e é tentada de novo na próxima abertura. */
  | { reason: 'kept'; dose: DoseInput | null }
  /** A correção era de um registro que foi apagado em outro aparelho. Descartada. */
  | { reason: 'doseGone'; dose: DoseInput }
  /** A dose já tinha outro registro, que é o que vale. Descartada. */
  | { reason: 'otherRecord'; dose: DoseInput; saved: Dose };

/** Na Web, quem guarda a fila é o próprio SDK. */
const isDurable = deviceStorage !== null;

const PATHS = { medications: medicationDocPath, schedules: scheduleDocPath, doses: doseDocPath };

const id = z.string().min(1);
const storedDose = z.literal('doses');
const storedWritesSchema = z.union([
  z.array(
    z.discriminatedUnion('collection', [
      z.object({
        collection: z.literal('medications'),
        id,
        kind: z.enum(['create', 'change']),
        data: z.unknown().transform((data) => parseMedicationInput(data)),
      }),
      z.object({
        collection: z.literal('schedules'),
        id,
        kind: z.literal('create'),
        data: z.unknown().transform((data) => parseScheduleInput(data)),
      }),
    ]),
  ),
  z.tuple([
    z.discriminatedUnion('kind', [
      z.object({
        collection: storedDose,
        id,
        kind: z.enum(['create', 'change']),
        data: z.unknown().transform((data) => parseDoseInput(data, null)),
      }),
      z.object({ collection: storedDose, id, kind: z.literal('delete') }),
    ]),
  ]),
]);

interface StoredWrites {
  key: string;
  /** `null`: ilegível. Fica guardada, porque uma versão mais nova do app pode saber lê-la. */
  writes: Writes | null;
}

const keyPrefix = (uid: string) => accountDataKey(uid, 'unsent/');
const sequenceOf = (key: string) => Number(key.slice(key.lastIndexOf('/') + 1));

function parseStored(content: string): Writes | null {
  try {
    return storedWritesSchema.parse(parseDatedJson(content));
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

const readDocument = (firestore: Firestore, uid: string, collection: keyof typeof PATHS, id: string) =>
  readFromServer(doc(firestore, PATHS[collection](uid, id)));

const isActive = (medication: DocumentSnapshot) => medication.get('status') === 'active';

async function explainMedicationRefusal(firestore: Firestore, uid: string, writes: MedicationWrite[]): Promise<'saved' | Refusal> {
  const created = writes.filter(({ kind }) => kind === 'create');
  if (created.length > 0) {
    // As gravações de um lote entram todas ou nenhuma.
    const snapshots = await Promise.all(created.map((write) => readDocument(firestore, uid, write.collection, write.id)));
    if (snapshots.every((snapshot) => snapshot.exists())) return 'saved';
  }
  const createdIds = new Set(created.map((write) => write.id));
  const medicationIds = writes
    .map((write) => (write.collection === 'medications' ? write.id : write.data.medicationId))
    .filter((medicationId) => !createdIds.has(medicationId));
  const medications = await Promise.all(medicationIds.map((medicationId) => readDocument(firestore, uid, 'medications', medicationId)));
  return { reason: medications.every(isActive) ? 'kept' : 'medicationGone', dose: null };
}

const MINUTE_MS = 60_000;
/** O mesmo que a pessoa informou. A tela mostra até o minuto: dois toques seguidos não são registros diferentes. */
const saysTheSame = (a: DoseInput, b: DoseInput) =>
  a.status === b.status &&
  (a.note ?? '') === (b.note ?? '') &&
  Math.abs((a.takenAt?.getTime() ?? 0) - (b.takenAt?.getTime() ?? 0)) < MINUTE_MS;

async function explainDoseRefusal(firestore: Firestore, uid: string, write: DoseWrite): Promise<'saved' | Refusal> {
  // Também para o que foi apagado: é a leitura que mostra se a instância do banco foi encerrada.
  const record = await readDocument(firestore, uid, 'doses', write.id);
  if (write.kind === 'delete') return record.exists() ? { reason: 'kept', dose: null } : 'saved';
  const dose = write.data;
  if (write.kind === 'create' && record.exists()) {
    const saved = parseDose(write.id, record.data());
    return saysTheSame(saved, dose) ? 'saved' : { reason: 'otherRecord', dose, saved };
  }
  if (!isActive(await readDocument(firestore, uid, 'medications', dose.medicationId))) return { reason: 'medicationGone', dose };
  return { reason: write.kind === 'change' && !record.exists() ? 'doseGone' : 'kept', dose };
}

const isDoseWrite = (writes: Writes): writes is [DoseWrite] => writes[0]?.collection === 'doses';

/** `closed`: a conta saiu antes da resposta. `dropped`: dependia de uma gravação que foi descartada. */
type Outcome = 'saved' | 'closed' | 'dropped' | Refusal;

const isKept = (outcome: Outcome) => outcome === 'closed' || (typeof outcome === 'object' && outcome.reason === 'kept');

/** O SDK responde assim quando a instância do banco é encerrada. */
const CLOSED_CODES = ['aborted', 'failed-precondition'];

/** Lê o servidor antes de dizer que falhou: a resposta da primeira tentativa pode ter se perdido. */
async function settleRefusal(firestore: Firestore, uid: string, key: string, writes: Writes): Promise<Outcome> {
  const explain = isDoseWrite(writes)
    ? explainDoseRefusal(firestore, uid, writes[0])
    : explainMedicationRefusal(firestore, uid, writes);
  const outcome = await explain.catch((error: unknown): Outcome => {
    logError('offline.explainRefusal', error);
    if (CLOSED_CODES.includes(errorCode(error) ?? '')) return 'closed';
    return { reason: 'kept', dose: isDoseWrite(writes) && writes[0].kind !== 'delete' ? writes[0].data : null };
  });
  // A conta saiu durante a leitura. Se ela voltar, a retomada cuida do que ficou guardado.
  if (outcome === 'closed' || currentFirestore() !== firestore) return 'closed';
  if (!isKept(outcome)) await forget(key);
  // Na Web, uma gravação posterior da mesma dose já foi enviada, e é ela que a pessoa quer.
  const isReplaced = !isDurable && isDoseWrite(writes) && lastOfDose(firestore).get(writes[0].id)?.key !== key;
  if (typeof outcome === 'object' && !isReplaced) for (const listener of refusalListeners) listener(outcome);
  return outcome;
}

/** Entrega ao SDK, que mostra a mudança na hora e a envia quando houver internet. */
function handOver(firestore: Firestore, uid: string, writes: Writes): Promise<void> {
  const batch = writeBatch(firestore);
  for (const write of writes) {
    const reference = doc(firestore, PATHS[write.collection](uid, write.id));
    const now = serverTimestamp();
    if (write.kind === 'delete') {
      batch.delete(reference);
      continue;
    }
    const { id: _id, ...fields } = { id: undefined, ...write.data };
    if (write.kind === 'create') {
      batch.set(reference, { ...fields, createdAt: now, ...(write.collection !== 'schedules' && { updatedAt: now }) });
    }
    // Mescla em vez de atualizar: depois de reabrir sem internet, o SDK ainda não conhece o documento.
    else batch.set(reference, { ...fields, updatedAt: now }, { merge: true });
  }
  return batch.commit();
}

/** Termina com a resposta do servidor. Nunca falha. */
async function commit(firestore: Firestore, uid: string, key: string, writes: Writes): Promise<Outcome> {
  try {
    // Com a conta saindo, a instância do banco pode ter sido encerrada, e o SDK falha antes mesmo de enviar.
    await handOver(firestore, uid, writes);
  } catch (error) {
    logError('offline.send', error);
    return settleRefusal(firestore, uid, key, writes);
  }
  await forget(key);
  return 'saved';
}

interface LastOfDose {
  key: string;
  write: DoseWrite;
  outcome: Promise<Outcome>;
}

/** A última gravação sem confirmação de cada dose, por instância do banco. */
const doseQueues = new WeakMap<Firestore, Map<string, LastOfDose>>();
function lastOfDose(firestore: Firestore): Map<string, LastOfDose> {
  const queue = doseQueues.get(firestore) ?? new Map<string, LastOfDose>();
  doseQueues.set(firestore, queue);
  return queue;
}

const pendingListeners = new Set<() => void>();
const announcePending = () => {
  for (const listener of pendingListeners) listener();
};

/** Dose com gravação sem confirmação: como ela fica se o servidor aceitar. */
export interface PendingDose {
  write: DoseWrite;
  savedAt: Date;
}

/** Só no Android, onde a gravação de uma dose pode estar esperando a anterior, sem que o SDK saiba dela. */
export const pendingDoses = (firestore: Firestore): PendingDose[] =>
  isDurable ? [...lastOfDose(firestore).values()].map(({ key, write }) => ({ write, savedAt: new Date(sequenceOf(key)) })) : [];

export function watchPendingDoses(listener: () => void): () => void {
  pendingListeners.add(listener);
  return () => {
    pendingListeners.delete(listener);
  };
}

/**
 * No Android, uma gravação por vez para cada dose. Desfazer um registro que não subiu espera a resposta dele: se outro
 * aparelho tiver registrado a mesma dose antes, o registro é recusado, e apagar levaria o do outro.
 * Na Web, tudo vai logo para o SDK: o que esperasse aqui se perderia ao fechar a página.
 */
function sendDose(firestore: Firestore, uid: string, key: string, write: DoseWrite): Promise<Outcome> {
  const queue = lastOfDose(firestore);
  const previous = isDurable ? queue.get(write.id)?.outcome : undefined;

  const sendAfter = async (before: Promise<Outcome>): Promise<Outcome> => {
    const outcome = await before;
    if (isKept(outcome) || currentFirestore() !== firestore) return 'closed';
    // Era sobre um registro que não ficou. Corrigir um registro apagado não impede o que vem depois.
    if (outcome !== 'saved' && !(typeof outcome === 'object' && outcome.reason === 'doseGone')) {
      await forget(key);
      return 'dropped';
    }
    return commit(firestore, uid, key, [write]);
  };
  const outcome = (previous ? sendAfter(previous) : commit(firestore, uid, key, [write])).then((result) => {
    // O que ficou guardado continua à mostra, como pendente.
    if (queue.get(write.id)?.key === key && !(isDurable && isKept(result))) queue.delete(write.id);
    announcePending();
    return result;
  });
  queue.set(write.id, { key, write, outcome });
  announcePending();
  return outcome;
}

/** Cada envio e a instância do banco dele: os de uma instância encerrada nunca terminam. */
const inFlight = new Map<Promise<void>, Firestore>();

/** Termina quando o que já teve resposta do servidor também saiu do aparelho. */
export async function settleAnsweredWrites(): Promise<void> {
  const firestore = currentFirestore();
  await Promise.all([...inFlight].flatMap(([settled, owner]) => (owner === firestore ? [settled] : [])));
}

function send(firestore: Firestore, uid: string, key: string, writes: Writes): void {
  const outcome = isDoseWrite(writes) ? sendDose(firestore, uid, key, writes[0]) : commit(firestore, uid, key, writes);
  const settled = outcome.then(() => void inFlight.delete(settled));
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
export function saveWrites(uid: string, writes: Writes): Promise<void> {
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
export async function readUnsentCollections(uid: string): Promise<(keyof typeof PATHS)[] | null> {
  const stored = await readStored(uid);
  if (stored.length === 0) return null;
  return [...new Set(stored.flatMap(({ writes }) => (writes ?? []).map(({ collection }) => collection)))];
}
