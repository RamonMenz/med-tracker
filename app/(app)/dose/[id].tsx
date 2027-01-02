import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { CorrectDoseForm } from '@/components/med/CorrectDoseForm';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { DosesWithId, useDoses } from '@/features/doses/DosesProvider';
import { useReturnTo } from '@/features/navigation/useReturnTo';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

/** Corrige um registro, de qualquer dia. */
export default function CorrectDoseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leave = useReturnTo('/');
  const [isErased, setIsErased] = useState(false);

  return (
    <Screen>
      <Text variant="title">Corrigir registro</Text>
      <DosesWithId id={id}>
        <Correction
          id={id}
          isErased={isErased}
          onDone={leave}
          onErased={() => {
            setIsErased(true);
            leave();
          }}
        />
      </DosesWithId>
    </Screen>
  );
}

interface CorrectionProps {
  id: string;
  isErased: boolean;
  onDone: () => void;
  onErased: () => void;
}

function Correction({ id, isErased, onDone, onErased }: CorrectionProps) {
  const { list, hasFailed } = useDoses();
  const dose = list?.items.find((item) => item.id === id);

  return (
    <>
      {dose ? (
        <CorrectDoseForm key={dose.id} dose={dose} onDone={onDone} onErased={onErased} />
      ) : (
        <>
          <Text accessibilityLiveRegion="polite">
            {isErased
              ? 'Você apagou este registro.'
              : hasFailed || list?.isConfirmed
                ? 'Este registro não está disponível aqui. Ele pode ter sido apagado em outro aparelho.'
                : 'Carregando…'}
          </Text>
          <Button label="Voltar" variant="ghost" onPress={onDone} />
        </>
      )}
    </>
  );
}
