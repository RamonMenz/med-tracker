import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { DoseIcon, type LucideIcon, MedicationIcon, NoticeIcon, ReminderIcon } from '@/components/ui/icons';
import { Text } from '@/components/ui/Text';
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

/** Os assuntos da apresentação, na primeira vez e quando revista em Ajustes. */
export function HowItWorks() {
  const { primary } = usePalette();

  return TOPICS.map(({ icon: Icon, title, text }) => (
    <Card key={title}>
      {/* Com zoom de 200%, os dois não cabem lado a lado: o título desce para a linha de baixo. */}
      <View className="flex-row flex-wrap items-center gap-3">
        <View className="shrink-0">
          <Icon size={24} color={primary} aria-hidden />
        </View>
        <Text variant="section" className="shrink grow basis-28">
          {title}
        </Text>
      </View>
      <Text>{text}</Text>
    </Card>
  ));
}
