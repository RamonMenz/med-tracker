import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { DayDose } from '@/features/doses/day-doses';
import { useOpenCorrection } from '@/features/doses/useOpenCorrection';

import { DoseStatus } from './DoseStatus';

/** O que foi registrado num dia dos remédios "se necessário". */
export function AsNeededRecords({ records }: { records: DayDose[] }) {
  const correct = useOpenCorrection();
  if (records.length === 0) return null;

  return (
    <Card>
      <Text variant="section">Se necessário</Text>
      {records.map((dose, index) => (
        <View key={dose.id} className={`gap-1 ${index === 0 ? '' : 'border-t border-light-border pt-3 dark:border-dark-border'}`}>
          <Text variant="label">{dose.medicationName}</Text>
          <Text>{dose.doseLabel}</Text>
          <DoseStatus dose={dose} />
          <View className="flex-row pt-2">
            <Button
              label="Corrigir"
              accessibilityLabel={`Corrigir, ${dose.medicationName}, ${dose.description}`}
              variant="secondary"
              className="grow"
              onPress={() => correct(dose.id)}
            />
          </View>
        </View>
      ))}
    </Card>
  );
}
