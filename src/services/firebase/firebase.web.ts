import { getApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, getAuth } from 'firebase/auth';
import {
  type Firestore,
  type FirestoreLocalCache,
  type FirestoreSettings,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
} from 'firebase/firestore';

import { firebaseOptions } from './options';

const app = getApps().length === 0 ? initializeApp(firebaseOptions()) : getApp();

/** No navegador, o SDK já guarda a sessão entre as visitas. */
export const auth: Auth = getAuth(app);

/**
 * A cópia local fica no navegador (IndexedDB): sem ela, o que ainda não subiu se perderia ao recarregar a página.
 * Num navegador sem IndexedDB, o SDK usa só a memória.
 *
 * As abas se falam pelo localStorage. Sem poder gravar nele, o Firestore inteiro falharia, e o app com ele.
 * Cheio: a cópia continua no disco, só sem a conversa entre abas. Bloqueado: o disco também está, e resta a memória.
 */
function chooseLocalCache(): FirestoreLocalCache {
  const key = 'storage-check';
  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch {
    return memoryLocalCache();
  }
  try {
    storage.setItem(key, '');
    storage.removeItem(key);
    return persistentLocalCache({ tabManager: persistentMultipleTabManager() });
  } catch {
    return persistentLocalCache({ tabManager: persistentSingleTabManager(undefined) });
  }
}

export function openFirestore(): Firestore {
  // Desde o Safari 26.4 (e todo navegador de iPhone), o `fetch` em pedaços segura o fim da resposta até chegar
  // mais alguma coisa, e o app ficaria esperando (firebase-js-sdk#9789). Sem ele, o SDK usa XMLHttpRequest.
  // A opção existe no SDK, mas não no tipo público.
  const settings = { localCache: chooseLocalCache(), useFetchStreams: false };
  return initializeFirestore(app, settings satisfies FirestoreSettings);
}
