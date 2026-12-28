import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';

import { type SignInResult, signInResultOf } from '@/features/auth/sign-in-result';
import { auth } from '@/services/firebase';

const ACCOUNT = { sub: 'conta-de-teste', email: 'pessoa@example.com', email_verified: true };

/**
 * A janela do Google exige internet. Aqui, a conta vai direto ao emulador, que aceita dados sem assinatura
 * e devolve uma sessão com o provedor google.com.
 */
export async function signInWithGoogle(): Promise<SignInResult> {
  try {
    await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify(ACCOUNT)));
    return 'signedIn';
  } catch (error) {
    return signInResultOf(error);
  }
}
