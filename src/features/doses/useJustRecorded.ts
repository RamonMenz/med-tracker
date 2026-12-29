import { useEffect, useState } from 'react';

import type { DoseInput } from '@/types/models';

import { useDoses } from './DosesProvider';

const UNDO_MS = 5 * 60_000;

/**
 * O último registro feito nesta tela: por 5 minutos, dá para desfazer com um toque. Depois, só por "Corrigir".
 * Só vale enquanto a dose está como foi registrada aqui: se valeu o registro de outro aparelho, ou se ela já foi
 * corrigida, desfazer apagaria outra coisa.
 */
export function useJustRecorded() {
  const { list } = useDoses();
  const [records, setRecords] = useState<DoseInput[]>([]);

  useEffect(() => {
    if (records.length === 0) return;
    const timer = setTimeout(() => setRecords([]), UNDO_MS);
    return () => clearTimeout(timer);
  }, [records]);

  function canUndo(id: string): boolean {
    const mine = records.find((record) => record.id === id);
    const current = list?.items.find((dose) => dose.id === id);
    if (mine === undefined || current === undefined) return false;
    // Só a dose tomada tem hora: comparar a hora já compara a situação.
    return current.note === mine.note && current.takenAt?.getTime() === mine.takenAt?.getTime();
  }

  return { canUndo, remember: setRecords };
}
