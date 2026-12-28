import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { signOut as signOutOfFirebase } from 'firebase/auth';

import { signOut } from '@/features/auth/signOut.native';

jest.mock('firebase/auth', () => ({ signOut: jest.fn(async () => undefined) }));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), signOut: jest.fn(async () => null) },
}));

beforeEach(() => jest.clearAllMocks());

test('sai do Google, para a próxima entrada deixar escolher a conta, e do app', async () => {
  await signOut();
  expect(GoogleSignin.signOut).toHaveBeenCalledTimes(1);
  expect(signOutOfFirebase).toHaveBeenCalledTimes(1);
});

test('uma falha do Google não impede a saída do app', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(GoogleSignin.signOut).mockRejectedValueOnce(new Error('sem serviços'));
  await signOut();
  expect(signOutOfFirebase).toHaveBeenCalledTimes(1);
});
