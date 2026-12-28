import AsyncStorage from '@react-native-async-storage/async-storage';

import { logError } from '@/lib/logger';

/** `system` acompanha o aparelho. */
export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];

/** Vale por aparelho: não é dado da conta, e sair ou excluir a conta não a apaga. */
export const THEME_PREFERENCE_KEY = 'theme-preference';

/** Sem escolha guardada, ou se ela não puder ser lida, segue o aparelho. */
export async function readThemePreference(): Promise<ThemePreference> {
  try {
    const stored = await AsyncStorage.getItem(THEME_PREFERENCE_KEY);
    return THEME_PREFERENCES.find((preference) => preference === stored) ?? 'system';
  } catch (error) {
    logError('theme.read', error);
    return 'system';
  }
}

/** Se falhar, a escolha vale até o app fechar. */
export async function writeThemePreference(preference: ThemePreference): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_PREFERENCE_KEY, preference);
  } catch (error) {
    logError('theme.write', error);
  }
}
