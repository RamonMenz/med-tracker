import { auth } from '../../src/services/firebase/firebase.web';
import { connectToEmulators } from './connect';

connectToEmulators(auth, '127.0.0.1');

export { auth };
