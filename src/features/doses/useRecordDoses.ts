import { useState } from 'react';

import { type DoseOutcome, recordOf } from '@/domain/dose-record';
import { timingOf } from '@/domain/dose-timing';
import { useSession } from '@/features/auth/SessionProvider';
import { readTimeZone } from '@/features/clock/useLocalNow';
import { listOf } from '@/lib/list-of';
import { logError } from '@/lib/logger';
import type { DoseInput, ExpectedDose } from '@/types/models';

import { acceptTap } from './accept-tap';
import { eraseDose, recordDose } from './doses.repo';
import { useDoses } from './DosesProvider';
import { useJustRecorded } from './useJustRecorded';

/** Dose prevista que ainda se pode registrar. */
export interface RecordableDose {
  expected: ExpectedDose;
  medicationName: string;
}

/** Registrar as doses de um horário. Longe dele, primeiro pergunta: `asking` diz o que falta responder. */
export function useRecordDoses() {
  const uid = useSession().user?.uid ?? null;
  const { list } = useDoses();
  const [asking, setAsking] = useState<{ timing: 'early' | 'late'; doses: RecordableDose[] } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { canUndo, remember } = useJustRecorded();

  async function save(doses: RecordableDose[], outcome: DoseOutcome, now: Date) {
    if (uid === null) return;
    setMessage(null);
    // Com a pergunta aberta, outro aparelho pode ter registrado alguma.
    const recorded = new Set(list?.items.map(({ id }) => id));
    const missing = doses.filter(({ expected }) => !recorded.has(expected.id));
    const saved: DoseInput[] = [];
    const failed: string[] = [];
    // Uma gravação para cada dose: se o servidor recusar uma, as outras ficam (RF-23).
    await Promise.all(
      missing.map(async ({ expected, medicationName }) => {
        try {
          const record = recordOf(expected, medicationName, readTimeZone(), outcome);
          await recordDose(uid, record, now);
          saved.push(record);
        } catch (error) {
          logError('doses.record', error);
          failed.push(medicationName);
        }
      }),
    );
    remember(saved);
    if (failed.length > 0) setMessage(`Não foi possível salvar o registro de ${listOf(failed)}. Tente de novo.`);
  }

  function take(doses: RecordableDose[]) {
    const [first] = doses;
    if (first === undefined || !acceptTap()) return;
    const now = new Date();
    const timing = timingOf(first.expected.scheduledFor, now);
    if (timing === 'near') void save(doses, { status: 'taken', takenAt: now, note: null }, now);
    else setAsking({ timing, doses });
  }

  function skip(doses: RecordableDose[]) {
    if (acceptTap()) void save(doses, { status: 'skipped', note: null }, new Date());
  }

  async function undo(doseId: string) {
    if (uid === null || !acceptTap()) return;
    setMessage(null);
    try {
      await eraseDose(uid, doseId);
    } catch (error) {
      logError('doses.undo', error);
      setMessage('Não foi possível desfazer. Tente de novo.');
    }
  }

  /** `null`: agora. */
  function answer(takenAt: Date | null) {
    if (asking === null || !acceptTap()) return;
    const now = new Date();
    setAsking(null);
    void save(asking.doses, { status: 'taken', takenAt: takenAt ?? now, note: null }, now);
  }

  return { asking, message, take, skip, canUndo, undo: (doseId: string) => void undo(doseId), answer, cancel: () => setAsking(null) };
}
