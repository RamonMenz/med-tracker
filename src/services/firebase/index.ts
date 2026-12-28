import { setLogLevel } from 'firebase/app';

import { auth } from './firebase';
import { limitAuthOpening } from './limit-auth-opening';

export { auth, firestore } from './firebase';

// Ao falhar, o SDK escreve no log do aparelho o pedido inteiro, com o que a pessoa gravou. As falhas chegam
// ao app de qualquer forma, e ele registra só o código (src/lib/logger.ts).
setLogLevel('silent');

limitAuthOpening(auth);
