import { eraseAcceptedConsent } from '@/features/privacy/accepted-consent.storage';
import { replaceFirestore } from '@/services/firebase';

/** Tudo o que este aparelho guarda de uma conta. Dado local novo da conta é apagado aqui. */
export async function eraseLocalAccountData(): Promise<void> {
  await replaceFirestore({ eraseLocalCopy: true });
  // Por último: se algo acima falhar, a próxima conta a entrar ainda sabe que há dados de outra.
  await eraseAcceptedConsent();
}
