import { useMemo } from 'react';

import { readTimeZone, useLocalNow } from '@/features/clock/useLocalNow';
import { useMedications } from '@/features/medications/MedicationsProvider';
import type { LocalDay } from '@/types/models';

import { type DaySlot, dayDoses, knowledgeOf } from './day-doses';
import { useDoses } from './DosesProvider';

/** As doses de um dia por horário. `null` até a lista de remédios chegar. */
export function useDay(day: LocalDay): DaySlot[] | null {
  const now = useLocalNow();
  const timeZone = readTimeZone();
  const { list: medications } = useMedications();
  const doses = useDoses();

  return useMemo(
    () =>
      medications === null
        ? null
        : dayDoses({ medications, records: doses.list?.items ?? null, knowledge: knowledgeOf(doses), day, now, timeZone }),
    [medications, doses, day, now, timeZone],
  );
}
