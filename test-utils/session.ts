import AsyncStorage from '@react-native-async-storage/async-storage';
import { act } from '@testing-library/react-native';
import { onAuthStateChanged, type User } from 'firebase/auth';

import { writeOnboardingSeen } from '@/features/onboarding/onboarding-seen.storage';
import { writeAcceptedConsent } from '@/features/privacy/accepted-consent.storage';
import { PRIVACY_POLICY_VERSION } from '@/lib/legal';

/** Faz o papel do SDK: avisa quem está conectado. Exige `jest.mock('firebase/auth')` no teste. */
export async function announceUser(uid: string | null): Promise<void> {
  const observers = jest.mocked(onAuthStateChanged).mock.calls.map(([, observer]) => observer);
  const user = uid === null ? null : ({ uid } as User);
  await act(async () => {
    for (const observer of observers) if (typeof observer === 'function') void observer(user);
  });
}

/** Aparelho em que `uid` já usou o app: autorizou e viu a apresentação. */
export async function prepareDeviceOf(uid: string): Promise<void> {
  await AsyncStorage.clear();
  await writeAcceptedConsent({ uid, version: PRIVACY_POLICY_VERSION });
  await writeOnboardingSeen();
}
