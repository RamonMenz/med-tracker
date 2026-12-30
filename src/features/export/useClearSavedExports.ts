import { useEffect } from 'react';

import { clearSavedCsv } from '@/lib/file';
import { logError } from '@/lib/logger';

/** Ao abrir o app: a cópia de uma exportação fica se ele for fechado antes de apagá-la. */
export function useClearSavedExports(): void {
  useEffect(() => {
    clearSavedCsv().catch((error: unknown) => logError('export.clear', error));
  }, []);
}
