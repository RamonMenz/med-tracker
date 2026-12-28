import { auth } from './firebase';
import { limitAuthOpening } from './limit-auth-opening';

export { auth, firestore } from './firebase';

limitAuthOpening(auth);
