import {
  collection, deleteDoc, doc, getCount, getDoc, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore/lite';

import { settleAnsweredWrites } from '@/features/offline/unsent-writes';
import { dosesCollectionPath, medicationDocPath, schedulesCollectionPath } from '@/lib/firestore-paths';
import { withTimeout } from '@/lib/with-timeout';
import { eraseAll, server } from '@/services/firebase/server';

/** Contar só ajuda a decidir: não vale segurar a pessoa. */
const COUNT_TIMEOUT_MS = 5_000;

const ofMedication = (path: string, medicationId: string) =>
  query(collection(server(), path), where('medicationId', '==', medicationId));
const medicationDoc = (uid: string, medicationId: string) => doc(server(), medicationDocPath(uid, medicationId));

/** Registros de dose do remédio que estão no servidor. */
export async function countDoses(uid: string, medicationId: string): Promise<number> {
  const snapshot = await withTimeout(getCount(ofMedication(dosesCollectionPath(uid), medicationId)), COUNT_TIMEOUT_MS);
  return snapshot.data().count;
}

/**
 * Confere a conexão antes de mudar qualquer coisa: se isto falhar, nada foi apagado. Também espera o que este aparelho
 * tinha a enviar, que chegaria depois e seria recusado. `false`: o remédio já foi apagado ou está sendo.
 */
export async function canMarkForDeletion(uid: string, medicationId: string): Promise<boolean> {
  const read = () => withTimeout(getDoc(medicationDoc(uid, medicationId)));
  await read();
  await withTimeout(settleAnsweredWrites());
  return (await read()).get('status') === 'active';
}

/** Depois da marca, as rules recusam agenda e dose deste remédio, também as que esperavam em outro aparelho. */
export const markForDeletion = (uid: string, medicationId: string): Promise<void> =>
  withTimeout(updateDoc(medicationDoc(uid, medicationId), { status: 'deleting', updatedAt: serverTimestamp() }));

/** Só com a marca feita. Pode ser chamada de novo, e por mais de um aparelho: o que já foi apagado não atrapalha. */
export async function eraseMarkedMedication(uid: string, medicationId: string): Promise<void> {
  await eraseAll(ofMedication(dosesCollectionPath(uid), medicationId));
  await eraseAll(ofMedication(schedulesCollectionPath(uid), medicationId));
  // Por último: é a marca nele que faz a exclusão continuar se parar no meio.
  await withTimeout(deleteDoc(medicationDoc(uid, medicationId)));
}
