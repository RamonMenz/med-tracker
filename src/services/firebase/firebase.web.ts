import { getApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, getAuth } from 'firebase/auth';

import { firebaseOptions } from './options';

const app = getApps().length === 0 ? initializeApp(firebaseOptions()) : getApp();

/** No navegador, o SDK já guarda a sessão entre as visitas. */
export const auth: Auth = getAuth(app);
