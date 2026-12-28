import AsyncStorage from '@react-native-async-storage/async-storage';

import { logError } from '@/lib/logger';

/** Vale por aparelho: não é dado da conta, e sair ou excluir a conta não a apaga. */
export const ONBOARDING_SEEN_KEY = 'onboarding-seen';
const SEEN = 'true';

/** Se não puder ser lida, a apresentação aparece de novo. */
export async function readOnboardingSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)) === SEEN;
  } catch (error) {
    logError('onboarding.read', error);
    return false;
  }
}

export async function writeOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, SEEN);
  } catch (error) {
    logError('onboarding.write', error);
  }
}
