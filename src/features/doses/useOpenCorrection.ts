import { useRouter } from 'expo-router';

import { acceptTap } from './accept-tap';

/** Abre um registro para corrigir. Um toque repetido abriria a tela duas vezes. */
export function useOpenCorrection(): (doseId: string) => void {
  const router = useRouter();
  return (doseId) => {
    if (acceptTap()) router.push({ pathname: '/dose/[id]', params: { id: doseId } });
  };
}
