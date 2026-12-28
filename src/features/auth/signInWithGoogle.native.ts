import { GoogleSignin } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import { GoogleAuthProvider, reauthenticateWithCredential, signInWithCredential, type User } from 'firebase/auth';

import { auth } from '@/services/firebase';

import { type SignInResult, signInResultOf } from './sign-in-result';

/** Com `user`, só confirma que quem está no aparelho é a mesma pessoa. */
export async function signInWithGoogle(user?: User): Promise<SignInResult> {
  try {
    // No Android, o Google também pede o identificador do tipo Web: é ele que o Firebase aceita.
    GoogleSignin.configure({ webClientId: Constants.expoConfig?.extra?.googleWebClientId });
    await GoogleSignin.hasPlayServices();
    // Sem isto, a conta seria a de antes, sem perguntar nada.
    if (user) await GoogleSignin.signOut();
    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') return 'cancelled';
    if (response.data.idToken === null) throw new Error('O Google não devolveu o token.');
    const credential = GoogleAuthProvider.credential(response.data.idToken);
    if (user) await reauthenticateWithCredential(user, credential);
    else await signInWithCredential(auth, credential);
    return 'signedIn';
  } catch (error) {
    return signInResultOf(error);
  }
}
