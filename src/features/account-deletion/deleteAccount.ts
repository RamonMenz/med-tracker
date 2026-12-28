import { deleteUser, getIdTokenResult, type User } from 'firebase/auth';

import { eraseLocalAccountData } from '@/features/auth/eraseLocalAccountData';
import { withTimeout } from '@/lib/with-timeout';

import { eraseStep, markForDeletion } from './account-deletion.repo';
import { DELETION_STEPS, type DeletionStep } from './deletion-steps';

export const NEEDS_IDENTITY_CODE = 'auth/requires-recent-login';

/** O Firebase só exclui a conta até 5 minutos depois da entrada. Um minuto fica para apagar os dados. */
const RECENT_SIGN_IN_MS = 4 * 60_000;

/** Pergunta ao servidor antes de apagar qualquer coisa: a conta não fica pela metade só por falta da confirmação. */
async function requireRecentSignIn(user: User): Promise<void> {
  const { issuedAtTime, authTime } = await withTimeout(getIdTokenResult(user, true));
  // As duas horas são do servidor: o relógio do aparelho não conta.
  if (Date.parse(issuedAtTime) - Date.parse(authTime) <= RECENT_SIGN_IN_MS) return;
  throw Object.assign(new Error('Entrada antiga.'), { code: NEEDS_IDENTITY_CODE });
}

/** Chame só depois da confirmação da pessoa. Pode ser chamada de novo: refaz tudo, e o que já foi apagado não atrapalha. */
export async function deleteAccount(
  user: User,
  { onMarked, onErased }: { onMarked: () => Promise<void>; onErased: (step: DeletionStep) => Promise<void> },
): Promise<void> {
  await requireRecentSignIn(user);
  await markForDeletion(user.uid);
  await onMarked();
  for (const step of DELETION_STEPS) {
    await eraseStep(user.uid, step);
    await onErased(step);
  }
  await eraseLocalAccountData();
  // Por último: sem a conta, não daria mais para apagar o resto.
  await deleteUser(user);
}
