import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { DoubtNotice } from '@/components/med/DoubtNotice';
import { HistoryDayCard } from '@/components/med/HistoryDayCard';
import { HistoryFilter } from '@/components/med/HistoryFilter';
import { RefusalNotice } from '@/components/med/RefusalNotice';
import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { ListScreen } from '@/components/ui/ListScreen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import type { HistoryGap } from '@/features/doses/history-gap';
import { useHistory } from '@/features/doses/useHistory';
import { useHistoryFilter } from '@/features/doses/useHistoryFilter';
import type { LocalDay } from '@/types/models';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

const GAP_MESSAGES: Record<HistoryGap, string> = {
  failed: 'Não foi possível ler todos os registros. Esta lista pode estar incompleta.',
  unconfirmed: 'O servidor ainda não respondeu. Esta lista pode estar incompleta.',
  unreadable: 'Parte dos seus dados não pôde ser lida. Esta lista pode estar incompleta.',
};

export default function HistoryRoute() {
  const router = useRouter();
  const today = useLocalNow().slice(0, 10);
  const { options, chosen, choose } = useHistoryFilter();
  const { days, gap, isLoading, isComplete, loadOlder, retry } = useHistory(chosen?.id ?? null);

  const openDay = useCallback((day: LocalDay) => router.push({ pathname: '/history/[day]', params: { day } }), [router]);

  return (
    <ListScreen
      data={days}
      keyExtractor={({ day }) => day}
      renderItem={({ item }) => (
        <View className="pb-4">
          <HistoryDayCard {...item} today={today} onOpen={openDay} />
        </View>
      )}
      onEndReached={loadOlder}
      ListHeaderComponent={
        <View className="gap-4 pb-4">
          <Text variant="title">Histórico</Text>
          <HistoryFilter options={options} chosen={chosen} onChoose={choose} />
          <RefusalNotice />
          {/* No alto, porque a lista não tem um fim à vista. */}
          {gap === null || (isLoading && days.length === 0) ? null : <Feedback tone="notice" message={GAP_MESSAGES[gap]} />}
          <DoubtNotice slots={days.flatMap(({ slots }) => slots)} />
        </View>
      }
      ListFooterComponent={
        <View className="gap-4">
          {isLoading ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
          {isComplete ? <Text>{days.length > 0 ? 'Não há dias mais antigos.' : chosen === null ? 'Nenhum registro.' : 'Nenhum registro deste remédio.'}</Text> : null}
          {retry === null ? null : <Button label="Tentar de novo" variant="secondary" onPress={retry} />}
          {loadOlder === null || isLoading ? null : <Button label="Mostrar dias mais antigos" variant="secondary" onPress={loadOlder} />}
        </View>
      }
    />
  );
}
