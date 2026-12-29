import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { DataNotices } from '@/components/med/DataNotices';
import { DoubtNotice } from '@/components/med/DoubtNotice';
import { SlotGroup } from '@/components/med/SlotGroup';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { isRecentDay } from '@/features/doses/DosesProvider';
import { useDay } from '@/features/doses/useDay';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { describeDay } from '@/lib/calendar';

/** Um dia do Histórico. Até a T-701, só os dias que o app já tem carregados. */
export default function HistoryDayRoute() {
  const router = useRouter();
  const { day } = useLocalSearchParams<{ day: string }>();
  const today = useLocalNow().slice(0, 10);
  const isAvailable = isRecentDay(day, today);

  return (
    <Screen>
      <View className="gap-1">
        <Text variant="title">Doses do dia</Text>
        {isAvailable ? <Text>{describeDay(day)}</Text> : null}
      </View>
      {isAvailable ? <Day day={day} /> : <Text>Este dia não está disponível aqui.</Text>}
      <Button label="Voltar" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}

function Day({ day }: { day: string }) {
  const { list, hasFailed } = useMedications();
  const slots = useDay(day);
  const isSure = list !== null && list.isConfirmed && list.unreadableCount === 0;

  return (
    <>
      {list === null && !hasFailed ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
      {slots?.map((slot) => <SlotGroup key={slot.slotTime} {...slot} />)}
      {isSure && slots?.length === 0 ? <Text>Nenhuma dose prevista neste dia.</Text> : null}
      <DoubtNotice slots={slots} />
      <DataNotices />
    </>
  );
}
