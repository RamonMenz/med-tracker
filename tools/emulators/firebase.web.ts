import { auth, openFirestore as openRealFirestore } from '../../src/services/firebase/firebase.web';
import { connectToEmulators } from './connect';

export const openFirestore = connectToEmulators(auth, openRealFirestore, '127.0.0.1');

export { auth };
