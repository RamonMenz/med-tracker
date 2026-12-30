import { useEffect, useRef, useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { readLocalNow, readTimeZone } from '@/features/clock/useLocalNow';
import { useDoses } from '@/features/doses/DosesProvider';
import type { Doses } from '@/features/doses/listen-when-ready';
import { gapOf, type HistoryGap } from '@/features/doses/history-gap';
import { useMedications } from '@/features/medications/MedicationsProvider';
import type { MedicationsList } from '@/features/medications/medications.repo';
import { saveCsv, SAVED_MESSAGE } from '@/lib/file';
import { logError } from '@/lib/logger';

import { fileNameOf, partsOf, type PeriodDraft, periodErrors, periodOf } from './export-period';
import { historyToCsv } from './history-csv';
import { readParts } from './read-parts';

const WARNINGS: Record<HistoryGap, string> = {
  failed: 'Não foi possível ler todos os registros. O arquivo pode ficar incompleto.',
  unconfirmed: 'O servidor não respondeu. O arquivo terá só o que está neste aparelho e pode ficar incompleto.',
  unreadable: 'Parte dos seus dados não pôde ser lida. O arquivo pode ficar incompleto.',
};
const NOTHING_FOUND: Record<HistoryGap | 'none', string> = {
  failed: 'Não foi possível ler os registros. Tente de novo.',
  unconfirmed: 'O servidor não respondeu, e este aparelho não tem doses deste período. Verifique a conexão e tente de novo.',
  unreadable: 'Não foi possível ler os registros deste período.',
  none: 'Não há doses neste período.',
};
const NO_MEDICATIONS: MedicationsList = { medications: [], schedules: [], isConfirmed: false, unreadableCount: 0, isPartial: true };
const NO_ANSWER: Doses = { list: null, hasFailed: true };

interface File {
  name: string;
  csv: string;
}

/** Escolher o período, ler, avisar se faltar algo e só então gerar o arquivo (RF-42). */
export function useExportCsv() {
  const uid = useSession().user?.uid ?? null;
  const medications = useMedications();
  const recent = useDoses().list;
  /** O que valer quando a leitura terminar, e não quando ela começou. */
  const latest = useRef({ medications, recent });
  useEffect(() => { latest.current = { medications, recent }; }, [medications, recent]);

  const [period, setPeriod] = useState<PeriodDraft>({ kind: 'all', firstDay: null, lastDay: null });
  const [isOpen, setIsOpen] = useState(false);
  const [hasTried, setHasTried] = useState(false);
  const [stage, setStage] = useState<'choosing' | 'reading' | 'saving'>('choosing');
  const [incomplete, setIncomplete] = useState<(File & { warning: string }) | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const stopReading = useRef<(() => void) | null>(null);
  useEffect(() => () => stopReading.current?.(), []);

  const today = readLocalNow().slice(0, 10);

  function open() {
    setPeriod({ kind: 'all', firstDay: null, lastDay: null });
    setHasTried(false);
    setStage('choosing');
    setIncomplete(null);
    setMessage(null);
    setSavedMessage(null);
    setIsOpen(true);
  }

  function cancel() {
    // Com o arquivo já entregue ao Android, não há o que desfazer.
    if (stage === 'saving') return;
    stopReading.current?.();
    setIsOpen(false);
  }

  async function save({ name, csv }: File) {
    setStage('saving');
    try {
      await saveCsv(name, csv);
      setSavedMessage(SAVED_MESSAGE);
      setIsOpen(false);
    } catch (error) {
      logError('export.save', error);
      setIncomplete(null);
      setMessage('Não foi possível gerar o arquivo. Tente de novo.');
    }
    setStage('choosing');
  }

  function exportPeriod() {
    setHasTried(true);
    setMessage(null);
    if (uid === null || Object.keys(periodErrors(period, today)).length > 0) return;
    const range = periodOf(period, today);
    const parts = partsOf(range, latest.current.medications.list ?? NO_MEDICATIONS, today);
    setStage('reading');
    stopReading.current?.();
    stopReading.current = readParts(uid, parts, (answers: Doses[]) => {
      const { medications: { list, hasFailed }, recent: recentList } = latest.current;
      const gap = gapOf([{ list, hasFailed }, ...answers]);
      const csv = historyToCsv({
        parts: parts.map((part, index) => ({ ...part, ...(answers[index] ?? NO_ANSWER) })),
        recent: recentList, medications: list ?? NO_MEDICATIONS, now: readLocalNow(), timeZone: readTimeZone(),
      });
      setStage('choosing');
      if (csv === null) return setMessage(NOTHING_FOUND[gap ?? 'none']);
      const file = { name: fileNameOf(range, today), csv };
      if (gap === null) void save(file);
      else setIncomplete({ ...file, warning: WARNINGS[gap] });
    });
  }

  return {
    open, cancel, exportPeriod, isOpen, stage, message, savedMessage, today, period,
    changePeriod: (change: Partial<PeriodDraft>) => setPeriod((last) => ({ ...last, ...change })),
    errors: hasTried ? periodErrors(period, today) : {},
    /** Falta dado: o arquivo espera a pessoa decidir. */
    warning: incomplete?.warning ?? null,
    exportAnyway: () => { if (incomplete !== null) void save(incomplete); },
  };
}
