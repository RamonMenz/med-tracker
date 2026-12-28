import { collection, getDocsFromCache, waitForPendingWrites } from 'firebase/firestore';

import { readUnsentCollections, settleAnsweredWrites } from '@/features/offline/unsent-writes';
import { dosesCollectionPath, medicationsCollectionPath, schedulesCollectionPath } from '@/lib/firestore-paths';
import { errorCode, logError } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';
import { currentFirestore } from '@/services/firebase';

/** O que está a caminho costuma chegar em menos que isto. */
const SENDING_WAIT_MS = 1_500;

const COLLECTIONS = [
  { name: 'medications', kind: 'remédios', path: medicationsCollectionPath },
  { name: 'schedules', kind: 'horários', path: schedulesCollectionPath },
  { name: 'doses', kind: 'doses', path: dosesCollectionPath },
] as const;

type CollectionName = (typeof COLLECTIONS)[number]['name'];
export type UnsentKind = (typeof COLLECTIONS)[number]['kind'];

/** Coleções com algo na fila do SDK. */
async function readPendingCollections(uid: string): Promise<CollectionName[]> {
  const firestore = currentFirestore();
  const snapshots = await Promise.all(COLLECTIONS.map(({ path }) => getDocsFromCache(collection(firestore, path(uid)))));
  return COLLECTIONS.filter((_, index) => snapshots[index]?.docs.some((item) => item.metadata.hasPendingWrites)).map(
    ({ name }) => name,
  );
}

/**
 * O que o servidor ainda não confirmou. `null`: nada. Lista vazia: há algo, mas não dá para dizer o quê, como um
 * registro apagado.
 */
export async function findUnsent(uid: string): Promise<UnsentKind[] | null> {
  let isQueueEmpty = false;
  try {
    // Sem nada a enviar, termina na hora, mesmo sem internet.
    await withTimeout(waitForPendingWrites(currentFirestore()).then(settleAnsweredWrites), SENDING_WAIT_MS);
    isQueueEmpty = true;
  } catch (error) {
    if (errorCode(error) !== 'timeout') logError('auth.waitForPendingWrites', error);
  }
  try {
    // O que o servidor recusou sai da fila do SDK, mas continua guardado no Android.
    const stored = await readUnsentCollections(uid);
    if (isQueueEmpty && stored === null) return null;
    const unsent = new Set<CollectionName>([...(stored ?? []), ...(await readPendingCollections(uid))]);
    return COLLECTIONS.filter(({ name }) => unsent.has(name)).map(({ kind }) => kind);
  } catch (error) {
    logError('auth.findUnsent', error);
    return [];
  }
}
