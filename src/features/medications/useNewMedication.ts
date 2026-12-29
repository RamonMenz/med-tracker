import { readLocalNow } from '@/features/clock/useLocalNow';

import { EMPTY_DRAFT, readDraft } from './medication-draft';
import { addMedication } from './medications.repo';
import { useMedicationDraft } from './useMedicationDraft';
import { useMedications } from './MedicationsProvider';

/** Cadastro de um remédio. Começa vazio a cada abertura da tela. */
export function useNewMedication() {
  const { list } = useMedications();
  const { form, submit } = useMedicationDraft(EMPTY_DRAFT);

  /** `true` se o remédio ficou guardado, com ou sem internet. */
  function save(): Promise<boolean> {
    const result = readDraft(form.draft, readLocalNow(), list?.schedules ?? []);
    return submit(result.errors, async (uid) => {
      if (result.errors === null) await addMedication(uid, result.medication, result.schedule);
    });
  }

  return { form, save };
}
