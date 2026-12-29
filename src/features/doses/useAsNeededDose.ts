import { useState } from 'react';

import { asNeededRecordOf, takenAtLocal } from '@/domain/dose-record';
import { addDays } from '@/domain/schedule';
import { useSession } from '@/features/auth/SessionProvider';
import { readTimeZone, useLocalNow } from '@/features/clock/useLocalNow';
import { formatDay } from '@/lib/calendar';
import { logError } from '@/lib/logger';
import type { Medication } from '@/types/models';

import { acceptTap } from './accept-tap';
import { knowledgeOf } from './day-doses';
import { eraseDose, newDoseId, recordDose } from './doses.repo';
import { useDoses } from './DosesProvider';
import { useJustRecorded } from './useJustRecorded';

/** Registrar um remédio "se necessário" com a hora atual, e o último registro só como informação (SEG-06). */
export function useAsNeededDose({ id: medicationId, name }: Medication, doseLabel: string) {
  const uid = useSession().user?.uid ?? null;
  const today = useLocalNow().slice(0, 10);
  const doses = useDoses();
  const { canUndo, remember } = useJustRecorded();
  const [message, setMessage] = useState<string | null>(null);

  const last = (doses.list?.items ?? [])
    .flatMap((dose) => (dose.medicationId === medicationId && dose.takenAt !== null ? { ...dose, takenAt: dose.takenAt } : []))
    .reduce<{ id: string; takenAt: Date; timeZone: string; isPending: boolean } | null>(
      (latest, dose) => (latest === null || dose.takenAt > latest.takenAt ? dose : latest),
      null,
    );

  function describeLast(): string | null {
    const [day, time] = (last === null ? null : takenAtLocal(last))?.split('T') ?? [];
    if (day === undefined) return null;
    const shownDay = day === today ? 'hoje' : day === addDays(today, -1) ? 'ontem' : `em ${formatDay(day)}`;
    // Sem a resposta do servidor, pode haver outro mais novo (SEG-08).
    return `${knowledgeOf(doses) === 'complete' ? 'Último registro' : 'Último registro neste aparelho'}: ${shownDay} às ${time}`;
  }

  async function run(failure: string, action: (account: string) => Promise<void>) {
    if (uid === null || !acceptTap()) return;
    setMessage(null);
    try {
      await action(uid);
    } catch (error) {
      logError('doses.asNeeded', error);
      setMessage(failure);
    }
  }

  const record = () =>
    run('Não foi possível salvar o registro. Tente de novo.', async (account) => {
      const now = new Date();
      const dose = asNeededRecordOf(
        { id: newDoseId(account), medicationId, medicationName: name, doseLabel, timeZone: readTimeZone() },
        { status: 'taken', takenAt: now, note: null },
      );
      await recordDose(account, dose, now);
      remember([dose]);
    });

  const undo = () =>
    run('Não foi possível desfazer. Tente de novo.', async (account) => {
      if (last !== null) await eraseDose(account, last.id);
    });

  return {
    lastRecord: describeLast(),
    /** Para corrigir. */
    lastId: last?.id ?? null,
    isPending: last?.isPending ?? false,
    message,
    record: () => void record(),
    undo: last !== null && canUndo(last.id) ? () => void undo() : null,
  };
}
