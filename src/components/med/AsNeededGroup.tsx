import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { MedicationItem } from '@/features/medications/medication-groups';

/** Remédios "se necessário": sem horário, sem lembrete e sem situação (RF-14). */
export function AsNeededGroup({ items }: { items: MedicationItem[] }) {
  if (items.length === 0) return null;

  return (
    <Card>
      <Text variant="section">Se necessário</Text>
      {items.map(({ medication, use }) => (
        <View key={medication.id} className="gap-1">
          <Text variant="label">{medication.name}</Text>
          {use.stage === 'unknown' ? null : <Text>{use.schedule.doseLabel}</Text>}
        </View>
      ))}
    </Card>
  );
}
