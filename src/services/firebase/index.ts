import { auth } from './firebase';
import { limitAuthOpening } from './limit-auth-opening';

export { auth } from './firebase';

limitAuthOpening(auth);
