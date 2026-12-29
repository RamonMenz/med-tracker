import { useNavigation, useRouter } from 'expo-router';

/**
 * Volta à lista, também quando a tela foi aberta direto pelo endereço. Se a pessoa já tiver saído enquanto o servidor
 * respondia, não faz nada: voltaria uma tela a mais.
 */
export function useReturnToMedications(): () => void {
  const router = useRouter();
  const navigation = useNavigation();
  return () => {
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/medications');
  };
}
