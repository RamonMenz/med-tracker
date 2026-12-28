import { useColorScheme as useNativeWindColorScheme } from 'nativewind';

import { colors, type ColorScheme } from './colors';

/** Lê do NativeWind, a mesma fonte das classes `dark:`: as duas não podem discordar. */
export function useColorScheme(): ColorScheme {
  return useNativeWindColorScheme().colorScheme === 'dark' ? 'dark' : 'light';
}

export function usePalette() {
  return colors[useColorScheme()];
}
