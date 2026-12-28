import { doc as cachedDoc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { collection, doc, getDocs, getFirestore, limit, query, setDoc, writeBatch } from 'firebase/firestore/lite';

import {
  accountDeletionDocPath,
  dosesCollectionPath,
  medicationsCollectionPath,
  schedulesCollectionPath,
  userDocPath,
} from '@/lib/firestore-paths';
import { logError } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';
import { auth, currentFirestore } from '@/services/firebase';

import type { DeletionStep } from './deletion-steps';

/** Limite de um lote do Firestore. */
const BATCH_SIZE = 500;
/** Um lote cheio demora com sinal fraco. Repetir é seguro: cada tentativa lista o servidor de novo. */
const BATCH_TIMEOUT_MS = 30_000;

const COLLECTION_PATHS = {
  doses: dosesCollectionPath,
  horários: schedulesCollectionPath,
  remédios: medicationsCollectionPath,
};

/**
 * O Firestore Lite fala direto com o servidor, sem cópia local nem fila: sem internet, falha na hora, e só termina
 * com a confirmação.
 */
const server = () => getFirestore(auth.app);

/** Depois do marcador, as rules recusam qualquer gravação da conta, também a que esperava em outro aparelho. */
export const markForDeletion = (uid: string): Promise<void> =>
  withTimeout(setDoc(doc(server(), accountDeletionDocPath(uid)), {}));

/** Termina quando o servidor confirma que não sobrou nada desta etapa. */
export async function eraseStep(uid: string, step: DeletionStep): Promise<void> {
  if (step === 'perfil') {
    const batch = writeBatch(server());
    batch.delete(doc(server(), userDocPath(uid)));
    await withTimeout(batch.commit(), BATCH_TIMEOUT_MS);
    return;
  }
  const page = query(collection(server(), COLLECTION_PATHS[step](uid)), limit(BATCH_SIZE));
  for (;;) {
    const { empty, docs } = await withTimeout(getDocs(page), BATCH_TIMEOUT_MS);
    if (empty) return;
    const batch = writeBatch(server());
    for (const { ref } of docs) batch.delete(ref);
    await withTimeout(batch.commit(), BATCH_TIMEOUT_MS);
  }
}

/** Avisa se a exclusão desta conta já começou, neste ou em outro aparelho. */
export function watchDeletionMarker(uid: string, onMarked: () => void): Unsubscribe {
  return onSnapshot(
    cachedDoc(currentFirestore(), accountDeletionDocPath(uid)),
    (snapshot) => {
      if (snapshot.exists()) onMarked();
    },
    (error) => logError('accountDeletion.watch', error),
  );
}
