import { useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { readLocalNow } from '@/features/clock/useLocalNow';
import { logError } from '@/lib/logger';

import { type DraftErrors, type DraftField, EMPTY_DRAFT, type MedicationDraft, readDraft } from './medication-draft';
import { addMedication } from './medications.repo';
import { useMedications } from './MedicationsProvider';

/** Campo do formulário cuja recusa deixa de valer quando o dado muda. */
const FIELDS_OF: Partial<Record<keyof MedicationDraft, DraftField[]>> = {
  use: ['use', 'times', 'weekdays', 'intervalHours', 'firstTime', 'endDay'],
  times: ['times', 'endDay'],
  isEveryDay: ['weekdays', 'endDay'],
  weekdays: ['weekdays', 'endDay'],
  intervalHours: ['intervalHours', 'firstTime', 'endDay'],
  firstTime: ['firstTime', 'endDay'],
  startsToday: ['startDay', 'endDay'],
  startDay: ['startDay', 'endDay'],
  hasEnd: ['endDay'],
};

/** Cadastro de um remédio. Começa vazio a cada abertura da tela. */
export function useNewMedication() {
  const uid = useSession().user?.uid ?? null;
  const { list } = useMedications();
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  function change(changes: Partial<MedicationDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
    setHasFailed(false);
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(changes) as (keyof MedicationDraft)[]) {
        for (const field of FIELDS_OF[key] ?? [key as DraftField]) delete next[field];
      }
      return next;
    });
  }

  /** `true` se o remédio ficou guardado, com ou sem internet. */
  async function save(): Promise<boolean> {
    if (uid === null) return false;
    const result = readDraft(draft, readLocalNow(), list?.schedules ?? []);
    setErrors(result.errors ?? {});
    setHasFailed(false);
    if (result.errors !== null) return false;
    setIsSaving(true);
    try {
      await addMedication(uid, result.medication, result.schedule);
      return true;
    } catch (error) {
      logError('medications.add', error);
      setHasFailed(true);
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  return { draft, errors, isSaving, hasFailed, change, save };
}
