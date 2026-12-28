import { collection, getDocsFromCache, waitForPendingWrites } from 'firebase/firestore';

import { dosesCollectionPath, medicationsCollectionPath, schedulesCollectionPath } from '@/lib/firestore-paths';
import { errorCode, logError } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';
import { currentFirestore } from '@/services/firebase';

/** O que está a caminho costuma chegar em menos que isto. */
const SENDING_WAIT_MS = 1_500;

const COLLECTIONS = [
  { kind: 'remédios', path: medicationsCollectionPath },
  { kind: 'horários', path: schedulesCollectionPath },
  { kind: 'doses', path: dosesCollectionPath },
] as const;

export type UnsentKind = (typeof COLLECTIONS)[number]['kind'];

/**
 * O que o servidor ainda não confirmou. `null`: nada. Lista vazia: há algo, mas não dá para dizer o quê, como um
 * registro apagado.
 */
export async function findUnsent(uid: string): Promise<UnsentKind[] | null> {
  const firestore = currentFirestore();
  try {
    // Sem nada a enviar, termina na hora, mesmo sem internet.
    await withTimeout(waitForPendingWrites(firestore), SENDING_WAIT_MS);
    return null;
  } catch (error) {
    if (errorCode(error) !== 'timeout') logError('auth.waitForPendingWrites', error);
  }
  try {
    const snapshots = await Promise.all(COLLECTIONS.map(({ path }) => getDocsFromCache(collection(firestore, path(uid)))));
    return COLLECTIONS.filter((_, index) => snapshots[index]?.docs.some((item) => item.metadata.hasPendingWrites)).map(
      ({ kind }) => kind,
    );
  } catch (error) {
    logError('auth.findUnsent', error);
    return [];
  }
}
