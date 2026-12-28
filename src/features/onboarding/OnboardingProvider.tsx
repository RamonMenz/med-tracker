import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { readOnboardingSeen, writeOnboardingSeen } from './onboarding-seen.storage';

interface Onboarding {
  isLoading: boolean;
  isSeen: boolean;
  finish: () => void;
}

const OnboardingContext = createContext<Onboarding | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [isSeen, setIsSeen] = useState<boolean | null>(null);

  useEffect(() => {
    void readOnboardingSeen().then(setIsSeen);
  }, []);

  const finish = useCallback(() => {
    setIsSeen(true);
    void writeOnboardingSeen();
  }, []);

  const onboarding = useMemo(() => ({ isLoading: isSeen === null, isSeen: isSeen === true, finish }), [isSeen, finish]);
  return <OnboardingContext value={onboarding}>{children}</OnboardingContext>;
}

export function useOnboarding(): Onboarding {
  const onboarding = useContext(OnboardingContext);
  if (onboarding === null) throw new Error('useOnboarding precisa do OnboardingProvider.');
  return onboarding;
}
