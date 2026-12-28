import type { Persistence, ReactNativeAsyncStorage } from '@firebase/auth';

// Existe na versão React Native do pacote, mas os tipos públicos dele só descrevem a do navegador.
declare module '@firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
