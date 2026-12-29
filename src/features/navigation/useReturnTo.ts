import { type Href, useNavigation, useRouter } from 'expo-router';

/**
 * Volta à tela anterior ou, se esta foi aberta direto pelo endereço, vai para `fallback`. Se a pessoa já tiver saído
 * enquanto o servidor respondia, não faz nada: voltaria uma tela a mais.
 */
export function useReturnTo(fallback: Href): () => void {
  const router = useRouter();
  const navigation = useNavigation();
  return () => {
    if (!navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  };
}
