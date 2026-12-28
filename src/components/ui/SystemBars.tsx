import { useEffect } from 'react';
import { StatusBar } from 'react-native';

import { useColorScheme } from '@/theme/useColorScheme';

import { applyNavigationBarTheme } from './navigation-bar';

/** Tempo para o Android terminar a troca de tema. */
const REAPPLY_DELAY_MS = 1000;

/**
 * Relógio, ícones e botões do Android legíveis sobre o tema do app. No Aferi, o Android às vezes perdia
 * o pedido feito durante a troca de tema, e repetir o mesmo valor não adiantava: por isso a segunda vez
 * passa pelo valor contrário.
 */
export function SystemBars() {
  const isDark = useColorScheme() === 'dark';
  const style = isDark ? 'light-content' : 'dark-content';

  useEffect(() => {
    void applyNavigationBarTheme(isDark);
    const timer = setTimeout(() => {
      StatusBar.setBarStyle(isDark ? 'dark-content' : 'light-content');
      StatusBar.setBarStyle(style);
      void applyNavigationBarTheme(isDark);
    }, REAPPLY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isDark, style]);

  return <StatusBar barStyle={style} />;
}
