import { errorCode, logError } from '@/lib/logger';

export type SignInResult = 'signedIn' | 'cancelled' | 'offline' | 'popupBlocked' | 'wrongAccount' | 'failed';

/** Cancelar é uma escolha da pessoa, não uma falha: a tela volta como estava. */
export const SIGN_IN_MESSAGES: Record<SignInResult, string | null> = {
  signedIn: null,
  cancelled: null,
  offline: 'Sem conexão com a internet. Verifique a rede e tente de novo.',
  popupBlocked: 'O navegador bloqueou a janela do Google. Permita janelas para este site e tente de novo.',
  wrongAccount: 'Essa é outra conta. Escolha a mesma com que você entrou no app.',
  failed: 'Não foi possível entrar. Tente de novo.',
};

const RESULT_BY_CODE: Partial<Record<string, SignInResult>> = {
  'auth/network-request-failed': 'offline',
  // NETWORK_ERROR dos serviços do Google no Android, que falham antes de chegar ao Firebase.
  '7': 'offline',
  'auth/popup-closed-by-user': 'cancelled',
  // Uma segunda janela foi aberta antes de a primeira fechar.
  'auth/cancelled-popup-request': 'cancelled',
  'auth/popup-blocked': 'popupBlocked',
  'auth/user-mismatch': 'wrongAccount',
};

export function signInResultOf(error: unknown): SignInResult {
  const result = RESULT_BY_CODE[errorCode(error) ?? ''] ?? 'failed';
  if (result === 'failed') logError('auth.signIn', error);
  return result;
}
