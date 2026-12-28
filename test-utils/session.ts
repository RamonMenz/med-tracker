import { act } from '@testing-library/react-native';
import { onAuthStateChanged, type User } from 'firebase/auth';

/** Faz o papel do SDK: avisa quem está conectado. Exige `jest.mock('firebase/auth')` no teste. */
export async function announceUser(uid: string | null): Promise<void> {
  const observers = jest.mocked(onAuthStateChanged).mock.calls.map(([, observer]) => observer);
  const user = uid === null ? null : ({ uid } as User);
  await act(async () => {
    for (const observer of observers) if (typeof observer === 'function') void observer(user);
  });
}
