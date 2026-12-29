import { useState } from 'react';

import { stopVersion } from '@/domain/schedule-change';
import { readLocalNow, useLocalNow } from '@/features/clock/useLocalNow';
import { useDoses } from '@/features/doses/DosesProvider';
import type { Medication, Schedule } from '@/types/models';

import { describeNextDoses, openMedication, readChanges } from './medication-changes';
import { changeMedication } from './medications.repo';
import { useMedicationDraft } from './useMedicationDraft';

/**
 * Mudar, encerrar ou retomar um remédio. O formulário fica com os dados do remédio com que montou: quem o usa precisa
 * montar outro para cada um (`key`). No Aferi, um formulário aproveitado gravava os valores de uma medição em outra.
 */
export function useChangeMedication(medication: Medication, schedules: Schedule[]) {
  const [opened] = useState(() =>
    openMedication(medication, schedules.filter(({ medicationId }) => medicationId === medication.id), readLocalNow()),
  );
  const [isResuming, setIsResuming] = useState(false);
  const { form, submit } = useMedicationDraft(opened.draft);
  const now = useLocalNow();
  const doses = useDoses().list?.items ?? [];
  const { draft, errors } = form;

  /** `true` se ficou guardado, com ou sem internet, ou se não havia nada a mudar. */
  function save(): Promise<boolean> {
    const savedAt = readLocalNow();
    const recordedToday = doses.filter(({ medicationId, day }) => medicationId === medication.id && day === savedAt.slice(0, 10));
    const recordedDoseIds = new Set(recordedToday.map(({ id }) => id));
    const result = readChanges({ opened, draft, isResuming, now: savedAt, schedules, recordedDoseIds });
    return submit(result.errors, async (uid) => {
      if (result.errors === null) await changeMedication(uid, medication.id, result.changes);
    });
  }

  const stop = () =>
    submit(null, async (uid) => {
      if (opened.schedule) await changeMedication(uid, medication.id, { schedules: [stopVersion(opened.schedule, readLocalNow())] });
    });

  const isAskingStart = draft.changeStart !== null || errors.changeStart !== undefined;
  const describe = (start: 'now' | 'tomorrow') => describeNextDoses(opened, draft, start, now, schedules);

  return {
    form,
    stage: opened.stage,
    isResuming,
    resume: () => setIsResuming(true),
    /** As duas escolhas da RF-15, ou `null` quando não há o que perguntar. */
    startChoices: isAskingStart ? { now: describe('now'), tomorrow: describe('tomorrow') } : null,
    save,
    stop,
  };
}
