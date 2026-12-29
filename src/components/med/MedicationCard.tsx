import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { MedicationItem } from '@/features/medications/medication-groups';
import { describeSchedule, describeUse } from '@/features/medications/schedule-text';

/** Nome e quantidade sempre juntos e nunca cortados: há remédios com nomes parecidos (B-20). */
export function MedicationCard({ medication, use, isPending }: MedicationItem) {
  const schedule = use.stage === 'unknown' ? null : use.schedule;

  return (
    <Card>
      <View className="gap-1">
        <Text variant="section">{medication.name}</Text>
        {schedule ? <Text variant="label">{schedule.doseLabel}</Text> : null}
      </View>
      {schedule && schedule.kind !== 'stopped' ? <Text>{describeSchedule(schedule)}</Text> : null}
      <Text>{describeUse(use)}</Text>
      {medication.note === null ? null : <Text variant="caption">{`Observação: ${medication.note}`}</Text>}
      {isPending ? <Text variant="caption">Pendente de sincronização</Text> : null}
    </Card>
  );
}
