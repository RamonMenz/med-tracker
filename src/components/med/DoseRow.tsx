import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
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

export interface DoseRowProps {
  dose: DayDose;
  slotTime: string;
  onTake: () => void;
  onSkip: () => void;
  /** `null`: passou o tempo de desfazer com um toque. */
  onUndo: (() => void) | null;
  onCorrect: () => void;
}

/** Nome e quantidade sempre juntos e nunca cortados (B-20). Só "Tomada" tem cor: o app não alarma (SEG-05). */
export function DoseRow({ dose, slotTime, onTake, onSkip, onUndo, onCorrect }: DoseRowProps) {
  const palette = usePalette();
  const { medicationName, doseLabel, state, description, delay, note, isPending, recordable } = dose;
  const nameOf = (action: string) => `${action}, ${medicationName}, ${slotTime}`;
  const isRecorded = state === 'taken' || state === 'skipped';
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
        {/* O leitor de tela diz a nova situação depois do toque, quando os botões somem. */}
        <Text color={color} className="flex-1" accessibilityLiveRegion="polite">
          {description}
        </Text>
      </View>
      {delay === null ? null : <Text variant="caption">{delay}</Text>}
      {note === null ? null : <Text variant="caption">{`Observação: ${note}`}</Text>}
      {isPending ? <Text variant="caption">Pendente de sincronização</Text> : null}
      {recordable === null ? null : (
        <View className="flex-row flex-wrap gap-2 pt-2">
          <Button label="Tomei" accessibilityLabel={nameOf('Tomei')} className="grow" onPress={onTake} />
          <Button label="Pular" accessibilityLabel={nameOf('Pular')} variant="secondary" className="grow" onPress={onSkip} />
        </View>
      )}
      {isRecorded ? (
        // "Corrigir" fica onde estava "Tomei": um toque a mais ali só abre uma tela, em vez de apagar o registro.
        <View className="flex-row flex-wrap gap-2 pt-2">
          <Button label="Corrigir" accessibilityLabel={nameOf('Corrigir')} variant="secondary" className="grow" onPress={onCorrect} />
          {onUndo === null ? null : (
            <Button label="Desfazer" accessibilityLabel={nameOf('Desfazer')} variant="ghost" className="grow" onPress={onUndo} />
          )}
        </View>
      ) : null}
    </View>
  );
}
