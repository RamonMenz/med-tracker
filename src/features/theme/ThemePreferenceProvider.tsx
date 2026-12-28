import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { readThemePreference, type ThemePreference, writeThemePreference } from './theme-preference.storage';
import { useApplyThemePreference } from './useApplyThemePreference';

interface ThemePreferenceValue {
  /** O que a pessoa escolheu. Para pintar, use `usePalette()` ou as classes `dark:`. */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const ThemePreferenceContext = createContext<ThemePreferenceValue | null>(null);

export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  // `null` até a leitura terminar: uma escolha feita antes disso prevalece sobre a guardada.
  const [chosen, setChosen] = useState<ThemePreference | null>(null);
  const preference = chosen ?? 'system';

  useApplyThemePreference(preference);

  useEffect(() => {
    let isActive = true;
    void readThemePreference().then((stored) => {
      if (isActive) setChosen((current) => current ?? stored);
    });
    return () => {
      isActive = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setChosen(next);
    void writeThemePreference(next);
  }, []);

  const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);

  return <ThemePreferenceContext value={value}>{children}</ThemePreferenceContext>;
}

export function useThemePreference(): ThemePreferenceValue {
  const value = useContext(ThemePreferenceContext);
  if (value === null) throw new Error('useThemePreference precisa do ThemePreferenceProvider.');
  return value;
}
