import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { addDays, nextDays } from '@/domain/schedule';
import { useSession } from '@/features/auth/SessionProvider';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { resumeUnsentWrites } from '@/features/offline/unsent-writes';
import { logError } from '@/lib/logger';
import type { LocalDay } from '@/types/models';

import { type DosesList, listenToDoses } from './doses.repo';

/** Hoje e o que veio logo antes. O período é curto por causa da cota de leituras (data-model §6). */
const DAYS_BEFORE_TODAY = 2;

/** Se os registros do dia estão entre os que o app mantém carregados. O texto pode vir de um endereço digitado. */
export const isRecentDay = (day: LocalDay, today: LocalDay): boolean =>
  nextDays(addDays(today, -DAYS_BEFORE_TODAY), DAYS_BEFORE_TODAY + 1).includes(day);

interface Doses {
  /** `null` até o aparelho ou o servidor responder. */
  list: DosesList | null;
  /** O servidor recusou a leitura. O que já estava na tela continua. */
  hasFailed: boolean;
}

const DosesContext = createContext<Doses | null>(null);

/** Registros recentes da conta, uma escuta só para o app inteiro. */
export function DosesProvider({ children }: { children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  const fromDay = addDays(useLocalNow().slice(0, 10), -DAYS_BEFORE_TODAY);
  const [received, setReceived] = useState<Doses & { uid: string | null }>({ uid: null, list: null, hasFailed: false });

  useEffect(() => {
    if (uid === null) return;
    let stop: (() => void) | null = null;
    let isActive = true;
    // Primeiro a fila: o que não subiu já aparece na primeira lista.
    void resumeUnsentWrites(uid).then(() => {
      if (!isActive) return;
      stop = listenToDoses(
        uid,
        fromDay,
        (list) => setReceived({ uid, list, hasFailed: false }),
        (error) => {
          logError('doses.listen', error);
          setReceived((last) => ({ uid, list: last.uid === uid ? last.list : null, hasFailed: true }));
        },
      );
    });
    return () => {
      isActive = false;
      stop?.();
    };
  }, [uid, fromDay]);

  // Na virada do dia, a lista anterior fica até a nova chegar; na troca de conta, não.
  const doses = useMemo(
    () => (received.uid === uid ? { list: received.list, hasFailed: received.hasFailed } : { list: null, hasFailed: false }),
    [received, uid],
  );
  return <DosesContext value={doses}>{children}</DosesContext>;
}

export function useDoses(): Doses {
  const doses = useContext(DosesContext);
  if (doses === null) throw new Error('useDoses precisa do DosesProvider.');
  return doses;
}
