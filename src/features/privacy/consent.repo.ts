import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';

import { userDocPath } from '@/lib/firestore-paths';
import { logError } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';
import { currentFirestore } from '@/services/firebase';

import { parseConsentInput, parseUserProfile } from './user-profile.schema';

/** Perfil ausente ou ilegível é "não aceitou": na dúvida, o app pede de novo. */
function acceptedVersion(profile: unknown): string | null {
  if (profile === undefined) return null;
  try {
    return parseUserProfile(profile).privacyConsent?.version ?? null;
  } catch (error) {
    logError('privacy.parseProfile', error);
    return null;
  }
}

/** Versão aceita segundo o servidor. Falha se ele não responder. */
export async function readAcceptedVersion(uid: string): Promise<string | null> {
  const snapshot = await withTimeout(getDocFromServer(doc(currentFirestore(), userDocPath(uid))));
  return acceptedVersion(snapshot.data());
}

/**
 * Só termina com a confirmação do servidor. É uma transação, e não uma escrita comum, porque sem internet a
 * escrita ficaria na fila e valeria depois, mesmo para quem desistiu.
 */
export async function saveAcceptedVersion(uid: string, version: string): Promise<void> {
  const profile = doc(currentFirestore(), userDocPath(uid));
  const save = runTransaction(
    profile.firestore,
    async (transaction) => {
      const snapshot = await transaction.get(profile);
      // Já aceita, por outro aparelho ou por uma tentativa sem resposta: a data original fica.
      if (acceptedVersion(snapshot.data()) === version) return;
      const updatedAt = serverTimestamp();
      const privacyConsent = { ...parseConsentInput({ version }), acceptedAt: serverTimestamp() };
      if (snapshot.exists()) transaction.update(profile, { updatedAt, privacyConsent });
      else transaction.set(profile, { createdAt: serverTimestamp(), updatedAt, privacyConsent });
    },
    // Sem internet, falha logo em vez de insistir: quem decide tentar de novo é a pessoa.
    { maxAttempts: 1 },
  );
  await withTimeout(save);
}
