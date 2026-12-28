import { auth, firestore } from '../../src/services/firebase/firebase.native';
import { connectToEmulators } from './connect';

// O computador, visto de dentro do emulador Android. Ao contrário do `adb reverse`, some em modo avião.
connectToEmulators(auth, firestore, '10.0.2.2');

export { auth, firestore };
