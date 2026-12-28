import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { PRIVACY_POLICY_VERSION } from '@/lib/legal';
import { logError } from '@/lib/logger';

import { type AcceptedConsent, readAcceptedConsent, writeAcceptedConsent } from './accepted-consent.storage';
import { readAcceptedVersion, saveAcceptedVersion } from './consent.repo';

type ServerAnswer = 'waiting' | 'notAccepted' | 'noResponse';

interface Consent {
  /** Até ler o que este aparelho já sabe. */
  isLoading: boolean;
  /** `true` só com o aceite da versão atual confirmado pelo servidor, agora ou antes. */
  hasConsent: boolean;
  /** O que o servidor disse, quando este aparelho não sabe do aceite. */
  serverAnswer: ServerAnswer;
  askAgain: () => void;
  /** Falha se o servidor não confirmar. */
  accept: () => Promise<void>;
}

const ConsentContext = createContext<Consent | null>(null);

export function ConsentProvider({ children }: { children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  const [accepted, setAccepted] = useState<AcceptedConsent | null | undefined>(undefined);
  // Com o `uid`: a resposta de uma conta nunca vale para outra.
  const [answer, setAnswer] = useState<{ uid: string; value: ServerAnswer } | null>(null);

  const isLoading = accepted === undefined;
  const hasConsent = uid !== null && accepted?.uid === uid && accepted.version === PRIVACY_POLICY_VERSION;
  const serverAnswer: ServerAnswer = answer !== null && answer.uid === uid ? answer.value : 'waiting';
  const uidToAsk = !isLoading && !hasConsent && serverAnswer === 'waiting' ? uid : null;

  useEffect(() => {
    void readAcceptedConsent().then(setAccepted);
  }, []);

  const remember = useCallback((acceptedBy: string) => {
    const consent = { uid: acceptedBy, version: PRIVACY_POLICY_VERSION };
    setAccepted(consent);
    void writeAcceptedConsent(consent);
  }, []);

  useEffect(() => {
    if (uidToAsk === null) return;
    let isActive = true;
    readAcceptedVersion(uidToAsk).then(
      (version) => {
        if (!isActive) return;
        if (version === PRIVACY_POLICY_VERSION) remember(uidToAsk);
        else setAnswer({ uid: uidToAsk, value: 'notAccepted' });
      },
      (error: unknown) => {
        logError('privacy.read', error);
        if (isActive) setAnswer({ uid: uidToAsk, value: 'noResponse' });
      },
    );
    return () => {
      isActive = false;
    };
  }, [uidToAsk, remember]);

  const askAgain = useCallback(() => setAnswer(null), []);

  const accept = useCallback(async () => {
    if (uid === null) return;
    await saveAcceptedVersion(uid, PRIVACY_POLICY_VERSION);
    remember(uid);
  }, [uid, remember]);

  const consent = useMemo(
    () => ({ isLoading, hasConsent, serverAnswer, askAgain, accept }),
    [isLoading, hasConsent, serverAnswer, askAgain, accept],
  );
  return <ConsentContext value={consent}>{children}</ConsentContext>;
}

export function useConsent(): Consent {
  const consent = useContext(ConsentContext);
  if (consent === null) throw new Error('useConsent precisa do ConsentProvider.');
  return consent;
}
