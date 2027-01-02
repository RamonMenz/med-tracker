import { initializeFirestore } from 'firebase/firestore';

import { openFirestore } from '@/services/firebase/firebase.web';

// Só importa o que o app pede ao SDK. A versão dele que o Jest carrega, a do React Native, já vem com
// `useFetchStreams: false`: lido nela, o valor estaria certo mesmo sem o app pedir.
jest.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
jest.mock('firebase/auth', () => ({ getAuth: () => ({}) }));
jest.mock('firebase/firestore', () => ({
  initializeFirestore: jest.fn(),
  memoryLocalCache: () => 'memória',
  persistentLocalCache: ({ tabManager }: { tabManager: string }) => `disco, ${tabManager}`,
  persistentMultipleTabManager: () => 'várias abas',
  persistentSingleTabManager: () => 'uma aba só',
}));
jest.mock('@/services/firebase/options', () => ({ firebaseOptions: () => ({}) }));

const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
const setItem = jest.fn();
const removeItem = jest.fn();

function openWith(readStorage: () => unknown) {
  Object.defineProperty(window, 'localStorage', { configurable: true, get: readStorage });
  openFirestore();
  return jest.mocked(initializeFirestore).mock.lastCall?.[1];
}

beforeEach(() => jest.resetAllMocks());

afterAll(() => {
  if (original) Object.defineProperty(window, 'localStorage', original);
  else Reflect.deleteProperty(window, 'localStorage');
});

test('localStorage normal: a cópia fica no disco e vale para várias abas, sem deixar nada do teste gravado', () => {
  expect(openWith(() => ({ setItem, removeItem }))).toMatchObject({ localCache: 'disco, várias abas' });
  expect(removeItem.mock.calls).toEqual([[setItem.mock.calls[0]?.[0]]]);
});

test('localStorage cheio: a cópia continua no disco, para uma aba só', () => {
  setItem.mockImplementation(() => { throw new Error('QuotaExceededError'); });
  expect(openWith(() => ({ setItem, removeItem }))).toMatchObject({ localCache: 'disco, uma aba só' });
});

test('localStorage bloqueado: a cópia fica na memória', () => {
  expect(openWith(() => { throw new Error('SecurityError'); })).toMatchObject({ localCache: 'memória' });
});

test('as respostas não chegam pelo fetch em pedaços, que trava no Safari', () => {
  expect(openWith(() => ({ setItem, removeItem }))).toMatchObject({ useFetchStreams: false });
});
