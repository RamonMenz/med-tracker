import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { signInWithCredential } from 'firebase/auth';

import { signInWithGoogle } from '@/features/auth/signInWithGoogle.native';
import { logError } from '@/lib/logger';
import { auth } from '@/services/firebase';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { googleWebClientId: 'cliente-web' } } },
}));
jest.mock('@/lib/logger', () => ({ ...jest.requireActual('@/lib/logger'), logError: jest.fn() }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn() },
}));
jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: { credential: (idToken: string) => ({ idToken }) },
  signInWithCredential: jest.fn(),
}));

type Response = Awaited<ReturnType<typeof GoogleSignin.signIn>>;
const accountWith = (idToken: string | null) => ({ type: 'success', data: { idToken } }) as Response;
const errorWith = (code: string) => Object.assign(new Error('texto interno'), { code });

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(GoogleSignin.signIn).mockResolvedValue(accountWith('token'));
});

test('troca o token do Google pela sessão do Firebase', async () => {
  expect(await signInWithGoogle()).toBe('signedIn');
  expect(GoogleSignin.configure).toHaveBeenCalledWith({ webClientId: 'cliente-web' });
  expect(signInWithCredential).toHaveBeenCalledWith(auth, { idToken: 'token' });
});

test('cancelar não é falha e não chega ao Firebase', async () => {
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: 'cancelled', data: null });
  expect(await signInWithGoogle()).toBe('cancelled');
  expect(signInWithCredential).not.toHaveBeenCalled();
  expect(logError).not.toHaveBeenCalled();
});

test('sem rede, no Google ou no Firebase', async () => {
  // 7 é o NETWORK_ERROR dos serviços do Google.
  jest.mocked(GoogleSignin.signIn).mockRejectedValueOnce(errorWith('7'));
  expect(await signInWithGoogle()).toBe('offline');
  jest.mocked(signInWithCredential).mockRejectedValueOnce(errorWith('auth/network-request-failed'));
  expect(await signInWithGoogle()).toBe('offline');
});

test('sem os serviços do Google, sem token ou com erro do Firebase: falha registrada', async () => {
  jest.mocked(GoogleSignin.hasPlayServices).mockRejectedValueOnce(errorWith('PLAY_SERVICES_NOT_AVAILABLE'));
  expect(await signInWithGoogle()).toBe('failed');
  jest.mocked(GoogleSignin.signIn).mockResolvedValueOnce(accountWith(null));
  expect(await signInWithGoogle()).toBe('failed');
  jest.mocked(signInWithCredential).mockRejectedValueOnce(errorWith('auth/internal-error'));
  expect(await signInWithGoogle()).toBe('failed');
  expect(logError).toHaveBeenCalledTimes(3);
});
