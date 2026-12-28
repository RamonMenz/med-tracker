import { setLogLevel } from 'firebase/app';
import {
  clearIndexedDbPersistence,
  type Firestore,
  setLogLevel as setFirestoreLogLevel,
  terminate,
} from 'firebase/firestore';
import { setLogLevel as setLiteLogLevel } from 'firebase/firestore/lite';

import { auth, openFirestore } from './firebase';
import { limitAuthOpening } from './limit-auth-opening';

export { auth } from './firebase';

// Ao falhar, o SDK escreve no log do aparelho o pedido inteiro, com o que a pessoa gravou. As falhas chegam
// ao app de qualquer forma, e ele registra só o código (src/lib/logger.ts). Uma chamada por pacote: no
// Android, cada um usa a própria cópia do módulo de log.
setLogLevel('silent');
setFirestoreLogLevel('silent');
setLiteLogLevel('silent');

limitAuthOpening(auth);

let firestore = openFirestore();
let lastReplacement: Promise<void> = Promise.resolve();

/** Chame a cada uso, sem guardar o resultado: a instância muda quando a conta muda. */
export const currentFirestore = (): Firestore => firestore;

/**
 * Encerra a instância atual e abre outra. O SDK só deixa apagar a cópia local com a instância encerrada, e uma
 * instância encerrada não volta a funcionar.
 */
export function replaceFirestore({ eraseLocalCopy }: { eraseLocalCopy: boolean }): Promise<void> {
  const replacement = lastReplacement.then(async () => {
    const previous = firestore;
    try {
      await terminate(previous);
      if (eraseLocalCopy) await clearIndexedDbPersistence(previous);
    } finally {
      firestore = openFirestore();
    }
  });
  lastReplacement = replacement.catch(() => undefined);
  return replacement;
}
