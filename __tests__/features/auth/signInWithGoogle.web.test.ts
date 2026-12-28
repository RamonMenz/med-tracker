import { signInWithPopup } from 'firebase/auth';

import { signInWithGoogle } from '@/features/auth/signInWithGoogle.web';

jest.mock('firebase/auth', () => ({ GoogleAuthProvider: jest.fn(), signInWithPopup: jest.fn() }));

test('entra pela janela do Google', async () => {
  expect(await signInWithGoogle()).toBe('signedIn');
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
