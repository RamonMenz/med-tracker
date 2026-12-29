import { useRouter } from 'expo-router';

import { RefusalNotice } from '@/components/med/RefusalNotice';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';

/** Tela provisória: a tela Hoje entra na fase 5. */
export default function IndexRoute() {
  const router = useRouter();

  return (
    <Screen>
      <Text variant="title">App em construção</Text>
      <RefusalNotice />
      <Button label="Remédios" onPress={() => router.push('/medications')} />
      <Button label="Ajustes" variant="secondary" onPress={() => router.push('/settings')} />
    </Screen>
  );
}
