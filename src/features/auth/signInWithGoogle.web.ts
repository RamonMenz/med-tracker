import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup, type User } from 'firebase/auth';

import { auth } from '@/services/firebase';

import { type SignInResult, signInResultOf } from './sign-in-result';

/** Com `user`, só confirma que quem está no aparelho é a mesma pessoa. */
export async function signInWithGoogle(user?: User): Promise<SignInResult> {
  try {
    if (user) await reauthenticateWithPopup(user, new GoogleAuthProvider());
    else await signInWithPopup(auth, new GoogleAuthProvider());
    return 'signedIn';
  } catch (error) {
    return signInResultOf(error);
  }
}
