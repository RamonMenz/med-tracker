import { errorCode, logError } from '@/lib/logger';

export type SignInResult = 'signedIn' | 'cancelled' | 'offline' | 'popupBlocked' | 'failed';

const RESULT_BY_CODE: Partial<Record<string, SignInResult>> = {
  'auth/network-request-failed': 'offline',
  // NETWORK_ERROR dos serviços do Google no Android, que falham antes de chegar ao Firebase.
  '7': 'offline',
  'auth/popup-closed-by-user': 'cancelled',
  // Uma segunda janela foi aberta antes de a primeira fechar.
  'auth/cancelled-popup-request': 'cancelled',
  'auth/popup-blocked': 'popupBlocked',
};

export function signInResultOf(error: unknown): SignInResult {
  const result = RESULT_BY_CODE[errorCode(error) ?? ''] ?? 'failed';
  if (result === 'failed') logError('auth.signIn', error);
  return result;
}
