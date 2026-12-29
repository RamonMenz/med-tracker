import { requireNativeModule } from 'expo';

import { logError } from '@/lib/logger';

interface SystemBarsModule {
  setWindowTheme: (isDark: boolean) => Promise<void>;
}

/** Põe no tema do app o que o Android desenha: a faixa dos botões, o calendário e o relógio (`native-modules/system-bars`). */
export async function applyWindowTheme(isDark: boolean): Promise<void> {
  try {
    await requireNativeModule<SystemBarsModule>('SystemBars').setWindowTheme(isDark);
  } catch (error) {
    // Só aparência: o app segue como o Android o deixou.
    logError('theme.window', error);
  }
}
