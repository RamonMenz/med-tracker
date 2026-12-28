import type { User } from 'firebase/auth';

import { signInWithGoogle as signInWithRealGoogle } from '../../src/features/auth/signInWithGoogle.native';
import { signInWithGoogle as signInWithEmulator } from './google.web';

let hasTriedRealGoogle = false;

/**
 * O primeiro toque usa o login de verdade. O emulador não tem os serviços do Google, e ele falha; mas isso
 * prova que a biblioteca nativa está no APK e que a falha vira uma mensagem.
 */
export function signInWithGoogle(user?: User) {
  if (hasTriedRealGoogle || user) return signInWithEmulator(user);
  hasTriedRealGoogle = true;
  return signInWithRealGoogle();
}
