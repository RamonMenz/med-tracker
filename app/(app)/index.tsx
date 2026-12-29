import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { AsNeededGroup } from '@/components/med/AsNeededGroup';
import { DataNotices } from '@/components/med/DataNotices';
import { DoubtNotice } from '@/components/med/DoubtNotice';
import { RefusalNotice } from '@/components/med/RefusalNotice';
import { SlotGroup } from '@/components/med/SlotGroup';
import { YesterdayNotice } from '@/components/med/YesterdayNotice';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { useDay } from '@/features/doses/useDay';
import { groupMedications } from '@/features/medications/medication-groups';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { describeDay } from '@/lib/calendar';

/** A tela inicial. Nada de menu antes das doses. */
export default function TodayRoute() {
  const router = useRouter();
  const now = useLocalNow();
  const today = now.slice(0, 10);
  const { list, hasFailed } = useMedications();
  const slots = useDay(today);
  const asNeeded = useMemo(
    () =>
      list === null
        ? []
        : groupMedications(list, now).inUse.filter(({ use }) => use.stage === 'inUse' && use.schedule.kind === 'asNeeded'),
    [list, now],
  );
  // Sem a resposta do servidor, a falta de um remédio ou de uma dose não prova nada.
  const isSure = list !== null && list.isConfirmed && list.unreadableCount === 0;

  return (
    <Screen
      footer={
        <>
          <Button label="Remédios" variant="ghost" className="grow" onPress={() => router.push('/medications')} />
          <Button label="Ajustes" variant="ghost" className="grow" onPress={() => router.push('/settings')} />
        </>
      }
    >
      <View className="gap-1">
        <Text variant="title">Hoje</Text>
        <Text>{describeDay(today)}</Text>
      </View>
      <RefusalNotice />
      {list === null && !hasFailed ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
      {slots?.map((slot) => <SlotGroup key={slot.slotTime} {...slot} />)}
      {isSure && list.medications.length === 0 ? (
        <>
          <Text>Nenhum remédio cadastrado.</Text>
          <Button label="Cadastrar remédio" size="lg" onPress={() => router.push('/medications/new')} />
        </>
      ) : null}
      {isSure && list.medications.length > 0 && slots?.length === 0 ? <Text>Nenhuma dose prevista para hoje.</Text> : null}
      <AsNeededGroup items={asNeeded} />
      <DoubtNotice slots={slots} />
      <YesterdayNotice today={today} />
      <DataNotices />
    </Screen>
  );
}
