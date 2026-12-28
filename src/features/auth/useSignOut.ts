import { useState } from 'react';

import { logError } from '@/lib/logger';

import { signOut as signOutOfAccount } from './signOut';

export function useSignOut() {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function signOut(): Promise<void> {
    setMessage(null);
    setIsSigningOut(true);
    try {
      await signOutOfAccount();
    } catch (error) {
      logError('auth.signOut', error);
      setMessage('Não foi possível sair. Tente de novo.');
    }
    setIsSigningOut(false);
  }

  return { signOut, isSigningOut, message };
}
