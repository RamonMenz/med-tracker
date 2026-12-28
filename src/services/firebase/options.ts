import Constants from 'expo-constants';
import type { FirebaseOptions } from 'firebase/app';

/** Valores públicos do projeto Firebase, vindos do app.config.ts. */
export function firebaseOptions(): FirebaseOptions {
  const options: FirebaseOptions | undefined = Constants.expoConfig?.extra?.firebase;
  if (!options) throw new Error('Configuração do Firebase ausente: confira o app.config.ts e o .env.local.');
  return options;
}
