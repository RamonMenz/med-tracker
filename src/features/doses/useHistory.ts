import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { readTimeZone, useLocalNow } from '@/features/clock/useLocalNow';
import { useMedications } from '@/features/medications/MedicationsProvider';

import { listenToOlderDoses } from './doses.repo';
import { useDoses } from './DosesProvider';
import { daysOfPart, type HistoryDay, type HistoryPart, newestPart, onlyMedication, partBefore, withRecent } from './history-days';
import { type Doses, listenWhenReady } from './listen-when-ready';

interface LoadedPart extends HistoryPart, Doses {
  /** `null`: todos. */
  medicationId: string | null;
  attempt: number;
  /** Muda quando se tenta de novo. */
  key: string;
}

const waitingPart = ({ from, to }: HistoryPart, medicationId: string | null, attempt = 0): LoadedPart => ({
  from, to, medicationId, attempt, key: JSON.stringify([medicationId, from, attempt]), list: null, hasFailed: false,
});

/** Por que a lista pode estar incompleta (SEG-08). */
export type HistoryGap = 'failed' | 'unconfirmed' | 'unreadable';

/**
 * As doses por dia, da mais nova para a mais antiga, em partes de 30 dias. O que já foi carregado continua ao vivo.
 * Na troca de conta, o app inteiro recomeça (`app/_layout.tsx`): nada daqui passa de uma para outra.
 *
 * `medicationId`: só as doses desse remédio; `null`, todas.
 */
export function useHistory(medicationId: string | null) {
  const uid = useSession().user?.uid ?? null;
  const now = useLocalNow();
  const today = now.slice(0, 10);
  const timeZone = readTimeZone();
  const { list: allMedications, hasFailed: haveMedicationsFailed } = useMedications();
  const medications = useMemo(
    () => (allMedications === null || medicationId === null ? allMedications : onlyMedication(allMedications, medicationId)),
    [allMedications, medicationId],
  );
  const { list: recent } = useDoses();
  // A primeira parte não tem fim: na virada do dia, o novo já está nela.
  const [parts, setParts] = useState<LoadedPart[]>(() => [waitingPart(newestPart(today), medicationId)]);
  // Trocar o filtro recomeça a lista, sem mostrar as doses do anterior.
  const isOtherFilter = parts[0]?.medicationId !== medicationId;
  if (isOtherFilter) setParts([waitingPart(newestPart(today), medicationId)]);
  const stops = useRef(new Map<string, () => void>());

  useEffect(() => {
    if (uid === null) return;
    const update = (key: string, change: (part: LoadedPart) => Partial<Doses>) =>
      setParts((current) => current.map((part) => (part.key === key ? { ...part, ...change(part) } : part)));
    for (const [key, stop] of stops.current) {
      if (parts.some((part) => part.key === key)) continue;
      stop();
      stops.current.delete(key);
    }
    for (const { key, from, to, medicationId: only } of parts) {
      if (stops.current.has(key)) continue;
      const stop = listenWhenReady(
        uid,
        (onList, onError) => listenToOlderDoses(uid, { from, to, ...(only !== null && { medicationId: only }) }, onList, onError),
        (list) => update(key, () => ({ list, hasFailed: false })),
        () => update(key, () => ({ hasFailed: true })),
      );
      stops.current.set(key, stop);
    }
  }, [uid, parts]);

  useEffect(() => {
    const started = stops.current;
    return () => {
      for (const stop of started.values()) stop();
      started.clear();
    };
  }, [uid]);

  // As partes antigas só mudam com os dados e na virada do dia; refazê-las a cada minuto travaria a tela.
  const newest = useMemo(() => {
    const [part] = parts;
    return showPart(part?.list ? { ...part, list: withRecent(part.list, recent) } : part, medications, now, timeZone);
  }, [parts, recent, medications, now, timeZone]);
  const older = useMemo(
    () => parts.slice(1).flatMap((part) => showPart(part, medications, `${today}T00:00`, timeZone)),
    [parts, medications, today, timeZone],
  );
  const days = useMemo(() => [...newest, ...older], [newest, older]);

  const last = parts[parts.length - 1];
  const isLoading = medications === null ? !haveMedicationsFailed : parts.some(({ list, hasFailed }) => list === null && !hasFailed);
  const havePartsFailed = parts.some(({ hasFailed }) => hasFailed);
  // Com uma parte por tentar de novo, seguir adiante deixaria um buraco no meio da lista.
  const next = last === undefined || medications === null || havePartsFailed ? null : partBefore(last, medications);

  const loadOlder = useCallback(() => {
    if (!isLoading && next !== null) setParts((current) => [...current, waitingPart(next, medicationId)]);
  }, [isLoading, next, medicationId]);

  // Meses sem nenhuma dose não aumentam a lista, e rolar até o fim não pediria mais.
  const isLastEmpty = last !== undefined && !days.some(({ day }) => last.to === null || day <= last.to);
  if (!isOtherFilter && isLastEmpty && !isLoading && next !== null) setParts([...parts, waitingPart(next, medicationId)]);

  const retry = useCallback(
    () =>
      setParts((current) =>
        current.map((part) => (part.hasFailed ? { ...waitingPart(part, part.medicationId, part.attempt + 1), list: part.list } : part)),
      ),
    [],
  );

  const lists = [medications, ...parts.map(({ list }) => list)].filter((list) => list !== null);
  const gap: HistoryGap | null =
    havePartsFailed || haveMedicationsFailed
      ? 'failed'
      : lists.some(({ isConfirmed }) => !isConfirmed)
        ? 'unconfirmed'
        : lists.some(({ unreadableCount }) => unreadableCount > 0)
          ? 'unreadable'
          : null;

  return {
    days,
    gap,
    isLoading,
    /** Chegou ao começo, com tudo confirmado. */
    isComplete: !isLoading && gap === null && last?.from === null,
    loadOlder: next === null ? null : loadOlder,
    retry: havePartsFailed ? retry : null,
  };
}

function showPart(part: LoadedPart | undefined, medications: ReturnType<typeof useMedications>['list'], now: string, timeZone: string): HistoryDay[] {
  if (part === undefined || part.list === null || medications === null) return [];
  return daysOfPart({ part, list: part.list, hasFailed: part.hasFailed, medications, now, timeZone });
}
