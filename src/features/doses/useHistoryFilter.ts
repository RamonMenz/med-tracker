import { useMemo, useState } from 'react';

import { useLocalNow } from '@/features/clock/useLocalNow';
import { groupMedications } from '@/features/medications/medication-groups';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { describeUse } from '@/features/medications/schedule-text';

export interface FilterOption {
  id: string;
  name: string;
  /** Quantidade e situação: há remédios com o mesmo nome (B-20). */
  detail: string;
}

/** Os remédios que o Histórico pode mostrar sozinhos, com os encerrados no fim. */
export function useHistoryFilter() {
  const now = useLocalNow();
  const { list } = useMedications();
  const [wantedId, choose] = useState<string | null>(null);

  const options = useMemo<FilterOption[]>(() => {
    if (list === null) return [];
    const { inUse, upcoming, ended, unknown } = groupMedications(list, now);
    return [...inUse, ...upcoming, ...ended, ...unknown].map(({ medication: { id, name }, use }) => ({
      id, name, detail: use.stage === 'unknown' ? describeUse(use) : `${use.schedule.doseLabel}. ${describeUse(use)}`,
    }));
  }, [list, now]);

  // Apagado, inclusive em outro aparelho: volta a mostrar todos.
  return { options, chosen: options.find(({ id }) => id === wantedId) ?? null, choose };
}
