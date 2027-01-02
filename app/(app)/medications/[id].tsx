import { useLocalSearchParams } from 'expo-router';

import { ChangeMedicationForm } from '@/components/med/ChangeMedicationForm';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { useReturnTo } from '@/features/navigation/useReturnTo';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

export default function ChangeMedicationRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = useReturnTo('/medications');
  const { list, hasFailed, requestedId } = useMedications();
  const medication = list?.medications.find((item) => item.id === id);

  return (
    <Screen>
      <Text variant="title">Mudar remédio</Text>
      {medication && list ? (
        <ChangeMedicationForm key={medication.id} medication={medication} schedules={list.schedules} onDone={leave} />
      ) : (
        <>
          <Text accessibilityLiveRegion="polite">
            {requestedId === id
              ? 'Você apagou este remédio.'
              : hasFailed || list?.isConfirmed
                ? 'Este remédio não está disponível. Ele pode ter sido apagado em outro aparelho.'
                : 'Carregando…'}
          </Text>
          <Button label="Voltar" variant="ghost" onPress={leave} />
        </>
      )}
    </Screen>
  );
}
