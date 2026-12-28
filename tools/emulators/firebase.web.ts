import { auth, firestore } from '../../src/services/firebase/firebase.web';
import { connectToEmulators } from './connect';

connectToEmulators(auth, firestore, '127.0.0.1');

export { auth, firestore };
