import { doc as cachedDoc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { collection, deleteDoc, doc, setDoc } from 'firebase/firestore/lite';

import {
  accountDeletionDocPath,
  dosesCollectionPath,
  medicationsCollectionPath,
  schedulesCollectionPath,
  userDocPath,
} from '@/lib/firestore-paths';
import { logError } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';
import { currentFirestore } from '@/services/firebase';
import { BATCH_TIMEOUT_MS, eraseAll, server } from '@/services/firebase/server';

import type { DeletionStep } from './deletion-steps';

const COLLECTION_PATHS = {
  doses: dosesCollectionPath,
  horários: schedulesCollectionPath,
  remédios: medicationsCollectionPath,
};

/** Depois do marcador, as rules recusam qualquer gravação da conta, também a que esperava em outro aparelho. */
export const markForDeletion = (uid: string): Promise<void> =>
  withTimeout(setDoc(doc(server(), accountDeletionDocPath(uid)), {}));

/** Termina quando o servidor confirma que não sobrou nada desta etapa. */
export async function eraseStep(uid: string, step: DeletionStep): Promise<void> {
  if (step === 'perfil') await withTimeout(deleteDoc(doc(server(), userDocPath(uid))), BATCH_TIMEOUT_MS);
  else await eraseAll(collection(server(), COLLECTION_PATHS[step](uid)));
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
