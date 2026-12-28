import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { type Refusal, resumeUnsentWrites, watchRefusals } from '@/features/offline/unsent-writes';
import { logError } from '@/lib/logger';

import { listenToMedications, type MedicationsList } from './medications.repo';

interface Medications {
  /** `null` até o aparelho ou o servidor responder. */
  list: MedicationsList | null;
  /** O servidor recusou a leitura. O que já estava na tela continua. */
  hasFailed: boolean;
  /** A última gravação recusada, até a pessoa ver o aviso. */
  refusal: Refusal | null;
  dismissRefusal: () => void;
}

const MedicationsContext = createContext<Medications | null>(null);

/**
 * Remédios e agendas da conta, uma escuta só para o app inteiro. Fica dentro de `(app)`, que só existe com a
 * autorização dada: entrar de novo na conta o monta outra vez, e o que não tinha subido é reenviado.
 */
export function MedicationsProvider({ children }: { children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  const [list, setList] = useState<MedicationsList | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  useEffect(() => watchRefusals(setRefusal), []);

  useEffect(() => {
    if (uid === null) return;
    let stop: (() => void) | null = null;
    let isActive = true;
    // Primeiro a fila: o que não subiu já aparece na primeira lista.
    void resumeUnsentWrites(uid).then(() => {
      if (!isActive) return;
      stop = listenToMedications(uid, setList, (error) => {
        logError('medications.listen', error);
        setHasFailed(true);
      });
    });
    return () => {
      isActive = false;
      stop?.();
      setList(null);
      setHasFailed(false);
    };
  }, [uid]);

  const medications = useMemo(
    () => ({ list, hasFailed, refusal, dismissRefusal: () => setRefusal(null) }),
    [list, hasFailed, refusal],
  );
  return <MedicationsContext value={medications}>{children}</MedicationsContext>;
}

export function useMedications(): Medications {
  const medications = useContext(MedicationsContext);
  if (medications === null) throw new Error('useMedications precisa do MedicationsProvider.');
  return medications;
}
