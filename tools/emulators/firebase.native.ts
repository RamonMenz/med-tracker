import { auth, openFirestore as openRealFirestore } from '../../src/services/firebase/firebase.native';
import { connectToEmulators } from './connect';
import { reportStalls } from './pulse';

reportStalls();

// O computador, visto de dentro do emulador Android. Ao contrário do `adb reverse`, some em modo avião.
export const openFirestore = connectToEmulators(auth, openRealFirestore, '10.0.2.2');

export { auth };
