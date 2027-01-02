import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AsNeededRecords } from '@/components/med/AsNeededRecords';
import { DataNotices } from '@/components/med/DataNotices';
import { DoubtNotice } from '@/components/med/DoubtNotice';
import { SlotGroup } from '@/components/med/SlotGroup';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { isCalendarDay } from '@/domain/schedule';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { DosesOfDay } from '@/features/doses/DosesProvider';
import { useAsNeededOfDay, useDay } from '@/features/doses/useDay';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { useReturnTo } from '@/features/navigation/useReturnTo';
import { describeDay } from '@/lib/calendar';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

/** Um dia do Histórico, para registrar e corrigir. */
export default function HistoryDayRoute() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const leave = useReturnTo('/history');
  const today = useLocalNow().slice(0, 10);
  const isAvailable = isCalendarDay(day) && day <= today;

  return (
    <Screen>
      <View className="gap-1">
        <Text variant="title">Doses do dia</Text>
        {isAvailable ? <Text>{describeDay(day)}</Text> : null}
      </View>
      {isAvailable ? (
        <DosesOfDay day={day}>
          <Day day={day} />
        </DosesOfDay>
      ) : (
        <Text>Este dia não está disponível aqui.</Text>
      )}
      <Button label="Voltar" variant="ghost" onPress={leave} />
    </Screen>
  );
}

function Day({ day }: { day: string }) {
  const { list, hasFailed } = useMedications();
  const slots = useDay(day);
  const asNeeded = useAsNeededOfDay(day);
  const isSure = list !== null && list.isConfirmed && list.unreadableCount === 0;

  return (
    <>
      {list === null && !hasFailed ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
      {slots?.map((slot) => <SlotGroup key={slot.slotTime} {...slot} />)}
      <AsNeededRecords records={asNeeded} />
      {isSure && slots?.length === 0 && asNeeded.length === 0 ? <Text>Nenhuma dose prevista neste dia.</Text> : null}
      <DoubtNotice slots={slots} />
      <DataNotices />
    </>
  );
}
