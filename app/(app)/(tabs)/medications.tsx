import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { MedicationCard } from '@/components/med/MedicationCard';
import { RefusalNotice } from '@/components/med/RefusalNotice';
import { ReminderNotices } from '@/components/reminders/ReminderNotices';
import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { groupMedications } from '@/features/medications/medication-groups';
import { useMedications } from '@/features/medications/MedicationsProvider';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

const SECTIONS = [
  { stage: 'inUse', title: 'Em uso' },
  { stage: 'upcoming', title: 'Começam depois' },
  { stage: 'ended', title: 'Encerrados' },
  { stage: 'unknown', title: 'Sem agenda' },
] as const;

export default function MedicationsRoute() {
  const router = useRouter();
  const now = useLocalNow();
  const { list, hasFailed, isErasing } = useMedications();
  const groups = useMemo(() => (list === null ? null : groupMedications(list, now)), [list, now]);
  const isEmpty = groups !== null && SECTIONS.every(({ stage }) => groups[stage].length === 0);

  return (
    <Screen isTab>
      <Text variant="title">Remédios</Text>
      <RefusalNotice />
      <ReminderNotices />
      {hasFailed ? (
        <Feedback tone="notice" message="Não foi possível ler seus remédios. Verifique a conexão e abra o app de novo." />
      ) : null}
      {isErasing ? (
        <Text accessibilityLiveRegion="polite">
          Apagando um remédio e o histórico dele. Se parar no meio, o app continua quando for aberto com internet.
        </Text>
      ) : null}
      {list === null && !hasFailed ? <Text accessibilityLiveRegion="polite">Carregando…</Text> : null}
      {list?.isConfirmed === false && !hasFailed ? (
        <Feedback
          tone="notice"
          message={
            isEmpty
              ? 'O servidor ainda não respondeu. Se você já cadastrou remédios, eles aparecem quando a conexão voltar.'
              : 'Mostrando o que está guardado neste aparelho. O servidor ainda não respondeu.'
          }
        />
      ) : null}
      {list && list.unreadableCount > 0 ? (
        <Feedback tone="notice" message="Parte dos seus dados não pôde ser lida, e a lista pode estar incompleta." />
      ) : null}
      {isEmpty && list?.isConfirmed && list.unreadableCount === 0 ? <Text>Nenhum remédio cadastrado.</Text> : null}
      <Button label="Cadastrar remédio" size="lg" onPress={() => router.push('/medications/new')} />
      {SECTIONS.map(({ stage, title }) =>
        groups === null || groups[stage].length === 0 ? null : (
          <View key={stage} className="gap-3">
            <Text variant="section">{title}</Text>
            {groups[stage].map((item) => (
              <MedicationCard
                key={item.medication.id}
                {...item}
                onChange={() => router.push({ pathname: '/medications/[id]', params: { id: item.medication.id } })}
              />
            ))}
          </View>
        ),
      )}
    </Screen>
  );
}
