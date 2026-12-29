import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useAsNeededDose } from '@/features/doses/useAsNeededDose';
import { useOpenCorrection } from '@/features/doses/useOpenCorrection';
import type { Medication } from '@/types/models';

/** O último registro é só informação: o app não diz se já pode tomar de novo (SEG-06). */
export function AsNeededRow({ medication, doseLabel }: { medication: Medication; doseLabel: string }) {
  const { lastRecord, lastId, isPending, message, record, undo } = useAsNeededDose(medication, doseLabel);
  const correct = useOpenCorrection();

  return (
    <View className="gap-1">
      <Text variant="label">{medication.name}</Text>
      <Text>{doseLabel}</Text>
      {/* Sempre montado: o leitor de tela só anuncia a mudança de um texto que já existia. */}
      <Text accessibilityLiveRegion="polite">{lastRecord}</Text>
      {isPending ? <Text variant="caption">Pendente de sincronização</Text> : null}
      <View className="flex-row flex-wrap gap-2 pt-2">
        <Button label="Registrar" accessibilityLabel={`Registrar, ${medication.name}`} variant="secondary" className="grow" onPress={record} />
        {undo === null ? null : (
          <Button label="Desfazer" accessibilityLabel={`Desfazer, ${medication.name}`} variant="ghost" className="grow" onPress={undo} />
        )}
        {lastId === null ? null : (
          <Button
            label="Corrigir"
            accessibilityLabel={`Corrigir o último registro, ${medication.name}`}
            variant="ghost"
            className="grow"
            onPress={() => correct(lastId)}
          />
        )}
      </View>
      {message === null ? null : <Feedback tone="notice" message={message} />}
    </View>
  );
}
