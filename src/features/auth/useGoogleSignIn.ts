import { useState } from 'react';

import type { SignInResult } from './sign-in-result';
import { signInWithGoogle } from './signInWithGoogle';

/** Cancelar é uma escolha da pessoa, não uma falha: a tela volta como estava. */
const MESSAGES: Record<SignInResult, string | null> = {
  signedIn: null,
  cancelled: null,
  offline: 'Sem conexão com a internet. Verifique a rede e tente de novo.',
  popupBlocked: 'O navegador bloqueou a janela do Google. Permita janelas para este site e tente de novo.',
  failed: 'Não foi possível entrar. Tente de novo.',
};

export function useGoogleSignIn() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function signIn(): Promise<void> {
    setMessage(null);
    setIsSigningIn(true);
    const result = await signInWithGoogle();
    setIsSigningIn(false);
    setMessage(MESSAGES[result]);
  }

  return { signIn, isSigningIn, message };
}
