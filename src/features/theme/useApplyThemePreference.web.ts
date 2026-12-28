import { colorScheme } from 'nativewind';
import { useLayoutEffect } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import type { ThemePreference } from './theme-preference.storage';

/**
 * Na Web, `system` é resolvido aqui: com ele, o NativeWind tira a classe `dark` da página, e as
 * classes `dark:` ficariam claras num aparelho escuro.
 */
export function useApplyThemePreference(preference: ThemePreference): void {
  const systemScheme = useSystemColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = preference === 'system' ? systemScheme : preference;

  // Antes de pintar, para não piscar em claro.
  useLayoutEffect(() => colorScheme.set(scheme), [scheme]);
}
