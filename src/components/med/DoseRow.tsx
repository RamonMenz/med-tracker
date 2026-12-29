import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import type { DayDose } from '@/features/doses/day-doses';

import { DoseStatus } from './DoseStatus';

export interface DoseRowProps {
  dose: DayDose;
  slotTime: string;
  onTake: () => void;
  onSkip: () => void;
  /** `null`: passou o tempo de desfazer com um toque. */
  onUndo: (() => void) | null;
  onCorrect: () => void;
}

/** Nome e quantidade sempre juntos e nunca cortados (B-20). */
export function DoseRow({ dose, slotTime, onTake, onSkip, onUndo, onCorrect }: DoseRowProps) {
  const { medicationName, doseLabel, state, recordable } = dose;
  const nameOf = (action: string) => `${action}, ${medicationName}, ${slotTime}`;
  const isRecorded = state === 'taken' || state === 'skipped';

  return (
    <View className="gap-1">
      <Text variant="label">{medicationName}</Text>
      <Text>{doseLabel}</Text>
      <DoseStatus dose={dose} isLive />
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
