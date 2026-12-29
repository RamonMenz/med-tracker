import { useCallback, useEffect, useMemo, useState } from 'react';

import { logError } from '@/lib/logger';
import { isNoResponse } from '@/lib/no-response';

import { canMarkForDeletion, eraseMarkedMedication, markForDeletion } from './medication-deletion.repo';
import type { MedicationsList } from './medications.repo';

/** Com o app aberto, uma exclusão que parou é tentada de novo depois disto. */
const RETRY_MS = 60_000;

const NOTHING_ERASED = 'Não foi possível apagar o remédio. Nada foi apagado. Tente de novo.';

/** O que dizer se não deu para apagar. `null`: o servidor aceitou, e o remédio não volta mais. */
async function requestDeletion(uid: string, medicationId: string): Promise<string | null> {
  try {
    if (!(await canMarkForDeletion(uid, medicationId))) return null;
  } catch (error) {
    logError('medications.checkDeletion', error);
    return isNoResponse(error) ? 'Para apagar o remédio, é preciso estar conectado à internet. Nada foi apagado.' : NOTHING_ERASED;
  }
  try {
    await markForDeletion(uid, medicationId);
    return null;
  } catch (error) {
    logError('medications.markForDeletion', error);
    // O pedido pode ter chegado: não dá para dizer que nada foi apagado.
    return isNoResponse(error) ? 'O servidor não respondeu. Verifique a conexão e tente de novo.' : NOTHING_ERASED;
  }
}

/** Apagar um remédio e o histórico, e continuar as exclusões que pararam no meio, deste ou de outro aparelho. */
export function useMedicationDeletion(uid: string | null, received: MedicationsList | null) {
  /** Aceitos pelo servidor. A escuta da lista pode demorar mais a saber. */
  const [accepted, setAccepted] = useState<string[]>([]);
  /** O último que a pessoa pediu para apagar aqui e o servidor não recusou. */
  const [requestedId, setRequestedId] = useState<string | null>(null);

  const erasingKey = (received?.medications ?? [])
    .filter(({ id, status }) => status === 'deleting' || accepted.includes(id))
    .map(({ id }) => id)
    .sort()
    .join('/');

  /** Sem os remédios que estão sendo apagados nem as agendas deles: nada deles aparece nem vira lembrete. */
  const list = useMemo(() => {
    if (received === null || erasingKey === '') return received;
    const erasing = new Set(erasingKey.split('/'));
    return {
      ...received,
      medications: received.medications.filter(({ id }) => !erasing.has(id)),
      schedules: received.schedules.filter(({ medicationId }) => !erasing.has(medicationId)),
    };
  }, [received, erasingKey]);

  // Sem resposta do servidor ainda, apagar só falharia.
  const canErase = uid !== null && received?.isConfirmed === true && erasingKey !== '';
  useEffect(() => {
    if (!canErase) return;
    let isActive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const erase = async () => {
      const results = await Promise.allSettled(erasingKey.split('/').map((id) => eraseMarkedMedication(uid, id)));
      const failures = results.flatMap((result) => (result.status === 'rejected' ? [result.reason as unknown] : []));
      for (const failure of failures) logError('medications.erase', failure);
      if (failures.length > 0 && isActive) retry = setTimeout(() => void erase(), RETRY_MS);
    };
    void erase();
    return () => {
      isActive = false;
      clearTimeout(retry);
    };
  }, [uid, canErase, erasingKey]);

  /** Chame só depois da confirmação da pessoa. Devolve o que dizer se não deu, ou `null`. */
  const deleteMedication = useCallback(
    async (medicationId: string): Promise<string | null> => {
      if (uid === null) return NOTHING_ERASED;
      setRequestedId(medicationId);
      const failure = await requestDeletion(uid, medicationId);
      if (failure === null) setAccepted((current) => [...current, medicationId]);
      else setRequestedId(null);
      return failure;
    },
    [uid],
  );

  return { list, isErasing: erasingKey !== '', requestedId, deleteMedication };
}
