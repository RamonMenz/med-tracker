import AsyncStorage from '@react-native-async-storage/async-storage';
// getReactNativePersistence só existe na versão React Native de @firebase/auth, que `firebase/auth` não exporta.
import { type Auth, getAuth, getReactNativePersistence, initializeAuth } from '@firebase/auth';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

import { firebaseOptions } from './options';

// Durante o desenvolvimento, salvar este arquivo o executa de novo, e iniciar duas vezes daria erro.
const isFirstRun = getApps().length === 0;

const app = isFirstRun ? initializeApp(firebaseOptions()) : getApp();

/** Sem a persistência declarada, a sessão ficaria só na memória e acabaria ao fechar o app. */
export const auth: Auth = isFirstRun
  ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })
  : getAuth(app);

export const firestore = getFirestore(app);
