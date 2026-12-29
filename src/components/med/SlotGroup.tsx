import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import type { DaySlot } from '@/features/doses/day-doses';

import { DoseRow } from './DoseRow';

/** As doses de um horário. */
export function SlotGroup({ slotTime, doses }: DaySlot) {
  return (
    <Card>
      <Text variant="section">{slotTime}</Text>
      {doses.map((dose, index) => (
        <View key={dose.id} className={index === 0 ? '' : 'border-t border-light-border pt-3 dark:border-dark-border'}>
          <DoseRow {...dose} />
        </View>
      ))}
    </Card>
  );
}
