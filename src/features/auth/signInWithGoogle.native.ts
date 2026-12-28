import { GoogleSignin } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';

import { auth } from '@/services/firebase';

import { type SignInResult, signInResultOf } from './sign-in-result';

export async function signInWithGoogle(): Promise<SignInResult> {
  try {
    // No Android, o Google também pede o identificador do tipo Web: é ele que o Firebase aceita.
    GoogleSignin.configure({ webClientId: Constants.expoConfig?.extra?.googleWebClientId });
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') return 'cancelled';
    if (response.data.idToken === null) throw new Error('O Google não devolveu o token.');
    await signInWithCredential(auth, GoogleAuthProvider.credential(response.data.idToken));
    return 'signedIn';
  } catch (error) {
    return signInResultOf(error);
  }
}
