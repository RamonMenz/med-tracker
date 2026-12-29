import { useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { readLocalNow } from '@/features/clock/useLocalNow';
import { logError } from '@/lib/logger';
import type { Dose } from '@/types/models';

import { type DoseDraft, type DoseDraftErrors, openRecord, readCorrection } from './dose-correction';
import { correctDose, eraseDose } from './doses.repo';

/** Corrigir ou apagar um registro. O formulário fica com os dados com que montou: use um `key` por registro (E-151). */
export function useCorrectDose(dose: Dose) {
  const uid = useSession().user?.uid ?? null;
  const [draft, setDraft] = useState(() => openRecord(dose, readLocalNow().slice(0, 10)));
  const [errors, setErrors] = useState<DoseDraftErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function change(changes: Partial<DoseDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
    setErrors({});
    setMessage(null);
  }

  /** `true` se ficou guardado, com ou sem internet. */
  async function run(failure: string, write: (account: string) => Promise<void>): Promise<boolean> {
    if (uid === null) return false;
    setMessage(null);
    setIsSaving(true);
    try {
      await write(uid);
      return true;
    } catch (error) {
      logError('doses.correct', error);
      setMessage(failure);
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function save(): Promise<boolean> {
    const now = new Date();
    const result = readCorrection(dose, draft, now);
    if (result.errors !== null) {
      setErrors(result.errors);
      return false;
    }
    const { record } = result;
    if (record === null) return true;
    return run('Não foi possível salvar. Tente de novo.', (account) => correctDose(account, record, now));
  }

  const erase = () => run('Não foi possível apagar o registro. Tente de novo.', (account) => eraseDose(account, dose.id));

  return { draft, errors, isSaving, message, change, save, erase };
}
