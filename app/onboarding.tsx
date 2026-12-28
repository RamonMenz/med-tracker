import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DoseIcon, type LucideIcon, MedicationIcon, NoticeIcon, ReminderIcon } from '@/components/ui/icons';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useOnboarding } from '@/features/onboarding/OnboardingProvider';
import { REMINDERS_NOTICE } from '@/features/onboarding/reminders-notice';
import { NOT_MEDICAL_ADVICE } from '@/lib/legal';
import { usePalette } from '@/theme/useColorScheme';

const TOPICS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: MedicationIcon,
    title: 'Cadastre seus remédios',
    text: 'Escreva o nome, a quantidade e os horários como estão na sua receita.',
  },
  {
    icon: DoseIcon,
    title: 'Registre cada dose',
    text: 'Marque se tomou ou pulou. Dá para corrigir depois, e funciona sem internet.',
  },
  { icon: ReminderIcon, title: 'Lembretes', text: REMINDERS_NOTICE },
  { icon: NoticeIcon, title: 'Não é orientação médica', text: NOT_MEDICAL_ADVICE },
];

/** Numa tela só, sem "Pular": o aviso sobre os lembretes não pode ficar para trás. */
export default function OnboardingRoute() {
  const { finish } = useOnboarding();
  const { primary } = usePalette();

  return (
    <Screen>
      <Text variant="title">Como funciona</Text>
      {TOPICS.map(({ icon: Icon, title, text }) => (
        <Card key={title}>
          <View className="flex-row items-center gap-3">
            <Icon size={24} color={primary} aria-hidden />
            <Text variant="section" className="shrink">
              {title}
            </Text>
          </View>
          <Text>{text}</Text>
        </Card>
      ))}
      <Button label="Começar" size="lg" onPress={finish} />
    </Screen>
  );
}
