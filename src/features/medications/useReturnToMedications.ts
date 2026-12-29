import { useRouter } from 'expo-router';

/** Volta à lista, também quando a tela foi aberta direto pelo endereço. */
export function useReturnToMedications(): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/medications'));
}
