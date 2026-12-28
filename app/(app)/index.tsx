import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';

/** Tela provisória: a tela Hoje entra na fase 5. */
export default function IndexRoute() {
  const router = useRouter();

  return (
    <Screen>
      <Text variant="title">App em construção</Text>
      <Button label="Ajustes" variant="secondary" onPress={() => router.push('/settings')} />
    </Screen>
  );
}
