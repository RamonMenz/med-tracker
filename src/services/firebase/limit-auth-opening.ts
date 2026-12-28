import type { Auth } from 'firebase/auth';

import { logError } from '@/lib/logger';

/**
 * Ao abrir, o SDK confere no servidor a conta guardada e só depois avisa que há alguém conectado. Sem rede,
 * a falha é imediata; com sinal fraco, ele espera 30 s na Web e 60 s no Android. Não há opção para esse
 * prazo, mas ele cai para 5 s quando `navigator.onLine` é `false` (no React Native, só se
 * `navigator.connection` também existir). Aqui isso vale até a abertura terminar. Vencido o prazo, o SDK
 * mantém a conta, como sem rede.
 *
 * Chamar logo depois de criar o Auth, no mesmo passo síncrono.
 */
export function limitAuthOpening(auth: Auth): void {
  if (typeof navigator === 'undefined') return;
  const overrides: PropertyDescriptorMap = { onLine: { configurable: true, value: false } };
  if (!('connection' in navigator)) overrides.connection = { configurable: true, value: undefined };
  try {
    Object.defineProperties(navigator, overrides);
  } catch (error) {
    // O app ainda abre, só que mais devagar com sinal fraco.
    logError('auth.limitOpening', error);
    return;
  }

  void auth.authStateReady().finally(() => {
    // Devolve o valor real, que no navegador vem do protótipo.
    for (const name of Object.keys(overrides)) Reflect.deleteProperty(navigator, name);
  });
}
