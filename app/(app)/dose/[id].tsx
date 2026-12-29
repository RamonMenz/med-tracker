import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { CorrectDoseForm } from '@/components/med/CorrectDoseForm';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useDoses } from '@/features/doses/DosesProvider';
import { useReturnTo } from '@/features/navigation/useReturnTo';

/** Corrige um registro. Até a T-701, só os dos dias que o app já tem carregados. */
export default function CorrectDoseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = useReturnTo('/');
  const { list, hasFailed } = useDoses();
  const [isErased, setIsErased] = useState(false);
  const dose = list?.items.find((item) => item.id === id);

  return (
    <Screen>
      <Text variant="title">Corrigir registro</Text>
      {dose ? (
        <CorrectDoseForm
          key={dose.id}
          dose={dose}
          onDone={leave}
          onErased={() => {
            setIsErased(true);
            leave();
          }}
        />
      ) : (
        <>
          <Text accessibilityLiveRegion="polite">
            {isErased
              ? 'Você apagou este registro.'
              : hasFailed || list?.isConfirmed
                ? 'Este registro não está disponível aqui. Ele pode ter sido apagado em outro aparelho.'
                : 'Carregando…'}
          </Text>
          <Button label="Voltar" variant="ghost" onPress={leave} />
        </>
      )}
    </Screen>
  );
}
