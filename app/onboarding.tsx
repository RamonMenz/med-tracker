import { HowItWorks } from '@/components/account/HowItWorks';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useOnboarding } from '@/features/onboarding/OnboardingProvider';

/** Numa tela só, sem "Pular": o aviso sobre os lembretes não pode ficar para trás. */
export default function OnboardingRoute() {
  const { finish } = useOnboarding();

  return (
    <Screen>
      <Text variant="title">Como funciona</Text>
      <HowItWorks />
      <Button label="Começar" size="lg" onPress={finish} />
    </Screen>
  );
}
