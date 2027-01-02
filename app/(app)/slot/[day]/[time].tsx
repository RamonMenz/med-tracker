import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { DataNotices } from '@/components/med/DataNotices';
import { DoubtNotice } from '@/components/med/DoubtNotice';
import { SlotGroup } from '@/components/med/SlotGroup';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { addDays, isCalendarDay } from '@/domain/schedule';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { DosesOfDay } from '@/features/doses/DosesProvider';
import { useDay } from '@/features/doses/useDay';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { useReturnTo } from '@/features/navigation/useReturnTo';
import { timeOfSlotPath } from '@/features/reminders/slot-path';
import { describeDay } from '@/lib/calendar';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

/** As doses de um horário: é o que a notificação abre (RF-32). */
export default function SlotRoute() {
  const { day, time: path } = useLocalSearchParams<{ day: string; time: string }>();
  const leave = useReturnTo('/');
  const today = useLocalNow().slice(0, 10);
  const time = timeOfSlotPath(path);
  // Depois de uma viagem para oeste, a dose de um aviso que já tocou pode ser de amanhã.
  const isAvailable = time !== null && isCalendarDay(day) && day <= addDays(today, 1);

  return (
    <Screen>
      <View className="gap-1">
        <Text variant="title">Doses do horário</Text>
        {isAvailable ? <Text>{`${describeDay(day)}, ${time}`}</Text> : null}
      </View>
      {isAvailable ? (
        <DosesOfDay day={day}>
          <Slot day={day} time={time} />
        </DosesOfDay>
      ) : (
        <Text>Este horário não está disponível aqui.</Text>
      )}
      <Button label="Voltar" variant="ghost" onPress={leave} />
    </Screen>
  );
}

function Slot({ day, time }: { day: string; time: string }) {
  const { list, hasFailed } = useMedications();
  const slots = useDay(day)?.filter(({ slotTime }) => slotTime === time) ?? null;
  const isSure = list !== null && list.isConfirmed && list.unreadableCount === 0;

  return (
    <>
      {list === null && !hasFailed ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
      {slots?.map((slot) => <SlotGroup key={slot.slotTime} {...slot} />)}
      {/* A agenda pode ter mudado depois do aviso. */}
      {isSure && slots?.length === 0 ? <Text>Nenhuma dose prevista neste horário.</Text> : null}
      <DoubtNotice slots={slots} />
      <DataNotices />
    </>
  );
}
