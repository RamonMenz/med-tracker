import { View } from 'react-native';

import { CheckIcon, ExpectedIcon, type LucideIcon, NotChosenIcon, SkippedIcon, UnknownIcon } from '@/components/ui/icons';
import { Text } from '@/components/ui/Text';
import type { DoseState } from '@/domain/dose-state';
import type { DayDose } from '@/features/doses/day-doses';
import { usePalette } from '@/theme/useColorScheme';

const ICONS: Record<DoseState, LucideIcon> = {
  taken: CheckIcon,
  skipped: SkippedIcon,
  unrecorded: NotChosenIcon,
  expected: ExpectedIcon,
  unknown: UnknownIcon,
};

/** Nome e quantidade sempre juntos e nunca cortados (B-20). Só "Tomada" tem cor: o app não alarma (SEG-05). */
export function DoseRow({ medicationName, doseLabel, state, description, isPending }: DayDose) {
  const palette = usePalette();
  const Icon = ICONS[state];
  const color = state === 'taken' ? palette.success : palette.text;

  return (
    <View className="gap-1">
      <Text variant="label">{medicationName}</Text>
      <Text>{doseLabel}</Text>
      <View className="flex-row items-start gap-2">
        <View className="h-6 justify-center">
          <Icon size={18} color={color} aria-hidden />
        </View>
        <Text color={color} className="flex-1">
          {description}
        </Text>
      </View>
      {isPending ? <Text variant="caption">Pendente de sincronização</Text> : null}
    </View>
  );
}
