import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

import { auth } from '@/services/firebase';

import { type SignInResult, signInResultOf } from './sign-in-result';

export async function signInWithGoogle(): Promise<SignInResult> {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    return 'signedIn';
  } catch (error) {
    return signInResultOf(error);
  }
}
