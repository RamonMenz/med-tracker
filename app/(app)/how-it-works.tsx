import { HowItWorks } from '@/components/account/HowItWorks';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useReturnTo } from '@/features/navigation/useReturnTo';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

/** A apresentação, revista a partir de Ajustes. */
export default function HowItWorksRoute() {
  const leave = useReturnTo('/settings');

  return (
    <Screen>
      <Text variant="title">Como funciona</Text>
      <HowItWorks />
      <Button label="Voltar" variant="ghost" onPress={leave} />
    </Screen>
  );
}
