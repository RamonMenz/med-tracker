import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { MedicationItem } from '@/features/medications/medication-groups';
import { describeNextChange, describeSchedule, describeUse } from '@/features/medications/schedule-text';

/** Nome e quantidade sempre juntos e nunca cortados: há remédios com nomes parecidos (B-20). */
export function MedicationCard({ medication, use, isPending, onChange }: MedicationItem & { onChange: () => void }) {
  const nextChange = describeNextChange(use);
  const schedule = use.stage === 'unknown' ? null : use.schedule;

  return (
    <Card>
      <View className="gap-1">
        <Text variant="section">{medication.name}</Text>
        {schedule ? <Text variant="label">{schedule.doseLabel}</Text> : null}
      </View>
      {schedule && schedule.kind !== 'stopped' ? <Text>{describeSchedule(schedule)}</Text> : null}
      <Text>{describeUse(use)}</Text>
      {nextChange === null ? null : <Text>{nextChange}</Text>}
      {medication.note === null ? null : <Text variant="caption">{`Observação: ${medication.note}`}</Text>}
      {isPending ? <Text variant="caption">Pendente de sincronização</Text> : null}
      <Button label="Mudar" accessibilityLabel={`Mudar, ${medication.name}`} variant="secondary" onPress={onChange} />
    </Card>
  );
}
