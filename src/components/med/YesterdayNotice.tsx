import { useRouter } from 'expo-router';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { addDays } from '@/domain/schedule';
import { countUnrecorded } from '@/features/doses/day-doses';
import { useDay } from '@/features/doses/useDay';
import { useMedications } from '@/features/medications/MedicationsProvider';
import type { LocalDay } from '@/types/models';

/** Quantas doses de ontem estão sem registro. Só aparece com tudo confirmado: antes disso, o número seria um palpite. */
export function YesterdayNotice({ today }: { today: LocalDay }) {
  const router = useRouter();
  const yesterday = addDays(today, -1);
  const { list } = useMedications();
  const count = countUnrecorded(useDay(yesterday) ?? []);
  if (count === 0 || list?.isConfirmed !== true) return null;

  return (
    <Card>
      <Text>{count === 1 ? 'Ontem, 1 dose ficou sem registro.' : `Ontem, ${count} doses ficaram sem registro.`}</Text>
      <Button label="Ver as doses de ontem" variant="secondary" onPress={() => router.push({ pathname: '/history/[day]', params: { day: yesterday } })} />
    </Card>
  );
}
