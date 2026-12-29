import { type Firestore, getDocs, getFirestore, limit, query, type Query, writeBatch } from 'firebase/firestore/lite';

import { withTimeout } from '@/lib/with-timeout';
import { auth } from '@/services/firebase';

/** Limite de um lote do Firestore. */
const BATCH_SIZE = 500;
/** Um lote cheio demora com sinal fraco. Repetir é seguro: cada tentativa lista o servidor de novo. */
export const BATCH_TIMEOUT_MS = 30_000;

/**
 * O Firestore Lite fala direto com o servidor, sem cópia local nem fila: sem internet, falha na hora, e só termina
 * com a confirmação. É o que apagar exige (DEC-27).
 */
export const server = (): Firestore => getFirestore(auth.app);

/** Termina quando o servidor confirma que não sobrou nenhum documento da consulta. */
export async function eraseAll(documents: Query): Promise<void> {
  const page = query(documents, limit(BATCH_SIZE));
  for (;;) {
    const { empty, docs } = await withTimeout(getDocs(page), BATCH_TIMEOUT_MS);
    if (empty) return;
    const batch = writeBatch(server());
    for (const { ref } of docs) batch.delete(ref);
    await withTimeout(batch.commit(), BATCH_TIMEOUT_MS);
  }
}
