import { reauthenticateWithPopup, signInWithPopup, type User } from 'firebase/auth';

import { signInWithGoogle } from '@/features/auth/signInWithGoogle.web';

jest.mock('firebase/auth', () => ({ GoogleAuthProvider: jest.fn(), signInWithPopup: jest.fn(), reauthenticateWithPopup: jest.fn() }));

test('entra pela janela do Google', async () => {
  expect(await signInWithGoogle()).toBe('signedIn');
});

test('com uma conta, só confirma a identidade; escolher outra não vale', async () => {
  jest.mocked(signInWithPopup).mockClear();
  const user = { uid: 'pessoa' } as User;
  expect(await signInWithGoogle(user)).toBe('signedIn');
  expect(jest.mocked(reauthenticateWithPopup).mock.calls[0]?.[0]).toBe(user);
  expect(signInWithPopup).not.toHaveBeenCalled();

  jest.mocked(reauthenticateWithPopup).mockRejectedValueOnce(
    Object.assign(new Error('texto interno'), { code: 'auth/user-mismatch' }),
  );
  expect(await signInWithGoogle(user)).toBe('wrongAccount');
});

test.each([
  ['auth/popup-closed-by-user', 'cancelled'],
  ['auth/cancelled-popup-request', 'cancelled'],
  ['auth/popup-blocked', 'popupBlocked'],
  ['auth/network-request-failed', 'offline'],
  ['auth/internal-error', 'failed'],
])('%s', async (code, result) => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(signInWithPopup).mockRejectedValueOnce(Object.assign(new Error('texto interno'), { code }));
  expect(await signInWithGoogle()).toBe(result);
});
