import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { DoubtNotice } from '@/components/med/DoubtNotice';
import { HistoryDayCard } from '@/components/med/HistoryDayCard';
import { RefusalNotice } from '@/components/med/RefusalNotice';
import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { ListScreen } from '@/components/ui/ListScreen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { type HistoryGap, useHistory } from '@/features/doses/useHistory';

const GAP_MESSAGES: Record<HistoryGap, string> = {
  failed: 'Não foi possível ler todos os registros. Esta lista pode estar incompleta.',
  unconfirmed: 'O servidor ainda não respondeu. Esta lista pode estar incompleta.',
  unreadable: 'Parte dos seus dados não pôde ser lida. Esta lista pode estar incompleta.',
};

export default function HistoryRoute() {
  const router = useRouter();
  const today = useLocalNow().slice(0, 10);
  const { days, gap, isLoading, isComplete, loadOlder, retry } = useHistory();

  return (
    <ListScreen
      data={days}
      keyExtractor={({ day }) => day}
      renderItem={({ item }) => (
        <View className="pb-4">
          <HistoryDayCard {...item} today={today} onOpen={() => router.push({ pathname: '/history/[day]', params: { day: item.day } })} />
        </View>
      )}
      onEndReached={loadOlder}
      ListHeaderComponent={
        <View className="gap-4 pb-4">
          <Text variant="title">Histórico</Text>
          <RefusalNotice />
          {/* No alto, porque a lista não tem um fim à vista. */}
          {gap === null || (isLoading && days.length === 0) ? null : <Feedback tone="notice" message={GAP_MESSAGES[gap]} />}
          <DoubtNotice slots={days.flatMap(({ slots }) => slots)} />
        </View>
      }
      ListFooterComponent={
        <View className="gap-4">
          {isLoading ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
          {isComplete ? <Text>{days.length === 0 ? 'Nenhum registro.' : 'Não há dias mais antigos.'}</Text> : null}
          {retry === null ? null : <Button label="Tentar de novo" variant="secondary" onPress={retry} />}
          {loadOlder === null || isLoading ? null : <Button label="Mostrar dias mais antigos" variant="secondary" onPress={loadOlder} />}
        </View>
      }
    />
  );
}
