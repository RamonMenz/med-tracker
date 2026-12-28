import { useState } from 'react';

import { SIGN_IN_MESSAGES } from './sign-in-result';
import { signInWithGoogle } from './signInWithGoogle';

export function useGoogleSignIn() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function signIn(): Promise<void> {
    setMessage(null);
    setIsSigningIn(true);
    const result = await signInWithGoogle();
    setIsSigningIn(false);
    setMessage(SIGN_IN_MESSAGES[result]);
  }

  return { signIn, isSigningIn, message };
}
