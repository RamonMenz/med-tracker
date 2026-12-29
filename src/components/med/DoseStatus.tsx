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

/** A situação sempre em texto. Só "Tomada" tem cor: o app não alarma (SEG-05). */
export function DoseStatus({ dose, isLive = false }: { dose: DayDose; isLive?: boolean }) {
  const palette = usePalette();
  const { state, description, delay, note, isPending } = dose;
  const Icon = ICONS[state];
  const color = state === 'taken' ? palette.success : palette.text;

  return (
    <>
      <View className="flex-row items-start gap-2">
        <View className="h-6 justify-center">
          <Icon size={18} color={color} aria-hidden />
        </View>
        {/* O leitor de tela diz a nova situação depois do toque, quando os botões somem. */}
        <Text color={color} className="flex-1" accessibilityLiveRegion={isLive ? 'polite' : undefined}>
          {description}
        </Text>
      </View>
      {delay === null ? null : <Text variant="caption">{delay}</Text>}
      {note === null ? null : <Text variant="caption">{`Observação: ${note}`}</Text>}
      {isPending ? <Text variant="caption">Pendente de sincronização</Text> : null}
    </>
  );
}
