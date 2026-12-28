import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useEntry } from '@/features/entry/useEntry';

/** Sem ela, o Expo Router mostra a página dele, em inglês. */
export default function NotFoundRoute() {
  const router = useRouter();
  const entry = useEntry() ?? '/';

  return (
    <Screen>
      <Text variant="title">Página não encontrada</Text>
      <Text>Este endereço não existe no app.</Text>
      <Button label="Ir para o início" onPress={() => router.replace(entry)} />
    </Screen>
  );
}
