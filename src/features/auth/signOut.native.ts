import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { signOut as signOutOfFirebase } from 'firebase/auth';

import { logError } from '@/lib/logger';
import { auth } from '@/services/firebase';

export async function signOut(): Promise<void> {
  try {
    // Sem isto, a próxima entrada usaria a mesma conta do Google, sem deixar escolher.
    GoogleSignin.configure();
    await GoogleSignin.signOut();
  } catch (error) {
    // A saída que protege os dados é a de baixo.
    logError('auth.signOutOfGoogle', error);
  }
  await signOutOfFirebase(auth);
}
