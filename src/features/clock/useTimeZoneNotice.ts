import { DateTime } from 'luxon';
import { useCallback, useEffect, useState } from 'react';

import { hasFixedTimes } from '@/features/medications/medication-groups';
import { useMedications } from '@/features/medications/MedicationsProvider';

import { readKnownTimeZone, writeKnownTimeZone } from './known-time-zone.storage';
import { readTimeZone, useLocalNow } from './useLocalNow';

/** Se os dois mostram horas diferentes agora. Cidades vizinhas podem ter fusos com nomes diferentes e a mesma hora. */
function showOtherTimes(known: string, current: string): boolean {
  const [before, after] = [known, current].map((zone) => DateTime.now().setZone(zone));
  return before.isValid && after.isValid && before.offset !== after.offset;
}

/** Depois de uma mudança de fuso, até a pessoa dizer que entendeu (SEG-10, B-03). Horário de verão não é mudança de fuso. */
export function useTimeZoneNotice(): { hasMoved: boolean; accept: () => Promise<void> } {
  const now = useLocalNow();
  const { list } = useMedications();
  const current = readTimeZone();
  const [known, setKnown] = useState<string | null | undefined>(undefined);

  useEffect(() => void readKnownTimeZone().then(setKnown), []);
  const accept = useCallback(() => writeKnownTimeZone(current).then(() => setKnown(current)), [current]);

  const isOther = typeof known === 'string' && showOtherTimes(known, current);
  const hasTimes = list !== null && hasFixedTimes(list, now);
  // Sem remédio com horário, não há o que dizer. Só vale com a lista inteira: a falta dela não prova nada.
  const hasNoTimes = !hasTimes && list !== null && list.isConfirmed && list.unreadableCount === 0;
  const shouldAdopt = known !== undefined && known !== current && (!isOther || hasNoTimes);
  useEffect(() => {
    if (shouldAdopt) void accept();
  }, [shouldAdopt, accept]);

  return { hasMoved: isOther && hasTimes, accept };
}
