import { signOut as signOutOfFirebase } from 'firebase/auth';

import { auth } from '@/services/firebase';

export const signOut = (): Promise<void> => signOutOfFirebase(auth);
