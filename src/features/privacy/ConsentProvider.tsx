import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { eraseLocalAccountData } from '@/features/auth/eraseLocalAccountData';
import { useSession } from '@/features/auth/SessionProvider';
import { PRIVACY_POLICY_VERSION } from '@/lib/legal';
import { logError } from '@/lib/logger';
import { replaceFirestore } from '@/services/firebase';

import { readAcceptedConsent, writeAcceptedConsent } from './accepted-consent.storage';
import { readAcceptedVersion, saveAcceptedVersion } from './consent.repo';

type ServerAnswer = 'waiting' | 'notAccepted' | 'noResponse';

interface Consent {
  /** Até ler o que este aparelho já sabe. */
  isLoading: boolean;
  /** `true` só com o aceite da versão atual confirmado pelo servidor, agora ou antes. */
  hasConsent: boolean;
  /** O que o servidor disse, quando este aparelho não sabe do aceite. */
  serverAnswer: ServerAnswer;
  askAgain: () => Promise<void>;
  /** Falha se o servidor não confirmar. */
  accept: () => Promise<void>;
}

const ConsentContext = createContext<Consent | null>(null);

/** Prepara o aparelho para a conta que entrou e diz se ele já sabe do aceite dela. */
async function openAccount(uid: string, isFirst: boolean): Promise<boolean> {
  const accepted = await readAcceptedConsent();
  try {
    // A conta anterior perdeu o acesso sem sair: os dados dela esperaram por ela até aqui.
    if (accepted !== null && accepted.uid !== uid) await eraseLocalAccountData();
    // Outra aba pode ter saído e apagado a cópia que esta instância usava.
    else if (!isFirst) await replaceFirestore({ eraseLocalCopy: false });
  } catch (error) {
    logError('privacy.openAccount', error);
  }
  return accepted?.uid === uid && accepted.version === PRIVACY_POLICY_VERSION;
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  // Com o `uid`: o que vale para uma conta nunca vale para outra.
  const [device, setDevice] = useState<{ uid: string; hasConsent: boolean } | null>(null);
  const [answer, setAnswer] = useState<{ uid: string; value: ServerAnswer } | null>(null);

  const isLoading = uid !== null && device?.uid !== uid;
  const hasConsent = !isLoading && device?.hasConsent === true;
  const serverAnswer: ServerAnswer = answer !== null && answer.uid === uid ? answer.value : 'waiting';
  const uidToAsk = !isLoading && !hasConsent && serverAnswer === 'waiting' ? uid : null;

  const hasOpenedAccount = useRef(false);

  useEffect(() => {
    if (uid === null) return;
    let isActive = true;
    void openAccount(uid, !hasOpenedAccount.current).then((hasLocalConsent) => {
      if (isActive) setDevice({ uid, hasConsent: hasLocalConsent });
    });
    hasOpenedAccount.current = true;
    return () => {
      isActive = false;
      // Ao voltar, a mesma conta é conferida de novo: sair apagou o que o aparelho sabia dela.
      setDevice(null);
      setAnswer(null);
    };
  }, [uid]);

  const remember = useCallback((acceptedBy: string) => {
    setDevice({ uid: acceptedBy, hasConsent: true });
    void writeAcceptedConsent({ uid: acceptedBy, version: PRIVACY_POLICY_VERSION });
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

  const askAgain = useCallback(async () => {
    try {
      // Depois de 10 s sem resposta, o SDK se dá por desconectado, e a mesma conexão falharia sem tentar.
      await replaceFirestore({ eraseLocalCopy: false });
    } catch (error) {
      logError('privacy.askAgain', error);
    }
    setAnswer(null);
  }, []);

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
