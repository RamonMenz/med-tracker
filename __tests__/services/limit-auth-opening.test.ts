import { getReactNativePersistence, initializeAuth } from '@firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp } from 'firebase/app';

import { limitAuthOpening } from '@/services/firebase/limit-auth-opening';

const originalFetch = globalThis.fetch;
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
let appCount = 0;

/** App reaberto com a conta guardada no aparelho. O SDK é o real: se uma atualização mudar o prazo dele, reprova aqui. */
async function openApp({ isLimited = true } = {}) {
  appCount += 1;
  const name = `abertura-${appCount}`;
  const user = {
    uid: 'pessoa', emailVerified: true, isAnonymous: false, providerData: [], apiKey: 'chave', appName: name,
    stsTokenManager: { refreshToken: 'token', accessToken: 'token', expirationTime: Date.now() + 3_600_000 },
  };
  await AsyncStorage.setItem(`firebase:authUser:chave:${name}`, JSON.stringify(user));
  const app = initializeApp({ apiKey: 'chave', projectId: 'demo-med-tracker', appId: 'app' }, name);
  const auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  if (isLimited) limitAuthOpening(auth);
  const opening = { auth, isOpen: false };
  void auth.authStateReady().then(() => { opening.isOpen = true; });
  return opening;
}

beforeEach(() => {
  jest.useFakeTimers();
  // Servidor mudo: aceita o pedido e nunca responde.
  globalThis.fetch = jest.fn(() => new Promise<never>(() => undefined));
  // O do React Native, sem `onLine` nem `connection`.
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { product: 'ReactNative' } });
});

afterEach(() => {
  jest.useRealTimers();
  globalThis.fetch = originalFetch;
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
});

test('sem o limite, o SDK espera meio minuto ou mais pelo servidor mudo', async () => {
  const opening = await openApp({ isLimited: false });
  await jest.advanceTimersByTimeAsync(29_000);
  expect(opening.isOpen).toBe(false);
  await jest.advanceTimersByTimeAsync(32_000);
  expect(opening.isOpen).toBe(true);
});

test('com o limite, abre em 5 segundos e mantém a conta', async () => {
  const opening = await openApp();
  await jest.advanceTimersByTimeAsync(4_900);
  expect(opening.isOpen).toBe(false);
  await jest.advanceTimersByTimeAsync(200);
  expect(opening.isOpen).toBe(true);
  expect(opening.auth.currentUser?.uid).toBe('pessoa');
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
});

test('depois da abertura, o estado da conexão volta a ser o real', async () => {
  await openApp();
  expect(navigator.onLine).toBe(false);
  await jest.advanceTimersByTimeAsync(5_100);
  expect('onLine' in navigator || 'connection' in navigator).toBe(false);
});
