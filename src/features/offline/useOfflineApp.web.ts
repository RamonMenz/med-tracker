import { useEffect } from 'react';

import { logError } from '@/lib/logger';

/** Baixar e guardar o app disputa rede e processador com a própria abertura. */
const START_DELAY_MS = 10_000;

/** Faz a Web abrir sem internet (`public/app-sw.js`). Navegador sem suporte ou em modo privado segue como antes. */
export function useOfflineApp(): void {
  useEffect(() => {
    // Em desenvolvimento, uma página guardada esconderia a mudança que se quer ver.
    if (__DEV__ || !('serviceWorker' in navigator)) return;
    const timer = setTimeout(() => {
      navigator.serviceWorker.register('/app-sw.js').catch((error: unknown) => logError('offline.register', error));
    }, START_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
}
