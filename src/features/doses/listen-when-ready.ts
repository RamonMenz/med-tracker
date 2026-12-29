import { resumeUnsentWrites } from '@/features/offline/unsent-writes';
import { logError } from '@/lib/logger';

import type { DosesList } from './doses.repo';

export interface Doses {
  /** `null` até o aparelho ou o servidor responder. */
  list: DosesList | null;
  /** O servidor recusou a leitura. O que já estava na tela continua. */
  hasFailed: boolean;
}

type Listen = (onList: (list: DosesList) => void, onError: (error: unknown) => void) => () => void;

/** Primeiro a fila: o que não subiu já aparece na primeira lista. */
export function listenWhenReady(uid: string, listen: Listen, onList: (list: DosesList) => void, onFailure: () => void): () => void {
  let stop: (() => void) | null = null;
  let isActive = true;
  void resumeUnsentWrites(uid).then(() => {
    if (!isActive) return;
    stop = listen(onList, (error) => {
      logError('doses.listen', error);
      onFailure();
    });
  });
  return () => {
    isActive = false;
    stop?.();
  };
}
