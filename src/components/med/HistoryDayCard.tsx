import { memo } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { DayDose } from '@/features/doses/day-doses';
import type { HistoryDay } from '@/features/doses/history-days';
import { describeDay, describeRecentDay } from '@/lib/calendar';
import type { LocalDay } from '@/types/models';

import { DoseStatus } from './DoseStatus';

export interface HistoryDayCardProps extends HistoryDay {
  today: LocalDay;
  onOpen: (day: LocalDay) => void;
}

/** Um dia do Histórico, só para ler. Registrar e corrigir ficam na tela do dia. Um dia que não mudou não é redesenhado. */
export const HistoryDayCard = memo(function HistoryDayCard({ day, slots, asNeeded, today, onOpen }: HistoryDayCardProps) {
  return (
    <Card>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text variant="section" className="shrink">{describeRecentDay(day, today)}</Text>
        <Button label="Abrir" accessibilityLabel={`Abrir ${describeDay(day)}`} variant="secondary" onPress={() => onOpen(day)} />
      </View>
      {slots.flatMap(({ slotTime, doses }) => doses.map((dose) => <Line key={dose.id} title={slotTime} dose={dose} />))}
      {asNeeded.map((dose) => <Line key={dose.id} title="Se necessário" dose={dose} />)}
    </Card>
  );
});

/** Nome e quantidade sempre juntos e nunca cortados (B-20). */
function Line({ title, dose }: { title: string; dose: DayDose }) {
  return (
    <View className="gap-1">
      <Text variant="label">{`${title}: ${dose.medicationName}, ${dose.doseLabel}`}</Text>
      <DoseStatus dose={dose} />
    </View>
  );
}
