import { getApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, getAuth } from 'firebase/auth';
import {
  type Firestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

import { firebaseOptions } from './options';

const app = getApps().length === 0 ? initializeApp(firebaseOptions()) : getApp();

/** No navegador, o SDK já guarda a sessão entre as visitas. */
export const auth: Auth = getAuth(app);

/**
 * A cópia local fica no navegador (IndexedDB): sem ela, o que ainda não subiu se perderia ao recarregar a página.
 * Vale para várias abas ao mesmo tempo. Num navegador sem IndexedDB, o SDK usa só a memória.
 */
export const openFirestore = (): Firestore =>
  initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
