import { colorScheme } from 'nativewind';
import { useEffect } from 'react';

import type { ThemePreference } from './theme-preference.storage';

/** No Android, `system` devolve o controle ao aparelho, e o NativeWind acompanha a troca sozinho. */
export function useApplyThemePreference(preference: ThemePreference): void {
  useEffect(() => colorScheme.set(preference), [preference]);
}
