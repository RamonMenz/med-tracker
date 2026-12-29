import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { MedicationItem } from '@/features/medications/medication-groups';

import { AsNeededRow } from './AsNeededRow';

/** Remédios "se necessário": sem horário, sem lembrete e sem situação (RF-14). */
export function AsNeededGroup({ items }: { items: MedicationItem[] }) {
  if (items.length === 0) return null;

  return (
    <Card>
      <Text variant="section">Se necessário</Text>
      {items.map(({ medication, use }, index) =>
        use.stage === 'unknown' ? null : (
          <View key={medication.id} className={index === 0 ? '' : 'border-t border-light-border pt-3 dark:border-dark-border'}>
            <AsNeededRow medication={medication} doseLabel={use.schedule.doseLabel} />
          </View>
        ),
      )}
    </Card>
  );
}
