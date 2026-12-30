import { useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { useReminders } from '@/features/reminders/RemindersProvider';
import { logError } from '@/lib/logger';

import { type DraftErrors, type DraftField, hasErrors, type MedicationDraft } from './medication-draft';

/** Campos cuja recusa deixa de valer quando o dado muda. O que não está aqui só mexe no campo de mesmo nome. */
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

export interface DraftForm {
  draft: MedicationDraft;
  errors: DraftErrors;
  isSaving: boolean;
  hasFailed: boolean;
  change: (changes: Partial<MedicationDraft>) => void;
}

/** Estado do formulário, no cadastro e na mudança. Lê `initial` só ao montar. */
export function useMedicationDraft(initial: MedicationDraft) {
  const uid = useSession().user?.uid ?? null;
  const { setIsPhoneBehind } = useReminders();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  function change(changes: Partial<MedicationDraft>) {
    // Mudando a agenda, a escolha entre agora e amanhã pode não servir mais: ela volta a ser pedida ao salvar.
    const isText = Object.keys(changes).every((key) => key === 'name' || key === 'note');
    setDraft((current) => ({ ...current, ...(isText ? {} : { changeStart: null }), ...changes }));
    setHasFailed(false);
    setErrors((current) => {
      const next: DraftErrors = { ...current };
      if (!isText) delete next.changeStart;
      for (const key of Object.keys(changes) as (keyof MedicationDraft)[]) {
        for (const field of FIELDS_OF[key] ?? [key as DraftField]) delete next[field];
      }
      return next;
    });
  }

  /** `true` se ficou guardado, com ou sem internet. */
  async function submit(found: DraftErrors | null, write: (uid: string) => Promise<unknown>): Promise<boolean> {
    if (uid === null) return false;
    setErrors(found ?? {});
    setHasFailed(false);
    if (found !== null && hasErrors(found)) return false;
    setIsSaving(true);
    try {
      await write(uid);
      setIsPhoneBehind(true);
      return true;
    } catch (error) {
      logError('medications.save', error);
      setHasFailed(true);
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  const form: DraftForm = { draft, errors, isSaving, hasFailed, change };
  return { form, submit };
}
