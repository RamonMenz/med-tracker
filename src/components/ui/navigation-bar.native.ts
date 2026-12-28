import { requireNativeModule } from 'expo';

import { logError } from '@/lib/logger';

interface SystemBarsModule {
  setNavigationBarTheme: (isDark: boolean) => Promise<void>;
}

/** Põe a faixa dos botões do Android no tema do app (`native-modules/system-bars`). */
export async function applyNavigationBarTheme(isDark: boolean): Promise<void> {
  try {
    await requireNativeModule<SystemBarsModule>('SystemBars').setNavigationBarTheme(isDark);
  } catch (error) {
    // Só aparência: o app segue como o Android o deixou.
    logError('theme.navigationBar', error);
  }
}
