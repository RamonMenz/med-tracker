import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';

import { logError } from '@/lib/logger';

import { Button } from './Button';
import { Card } from './Card';
import { reopenScreen } from './reopen-screen';
import { Screen } from './Screen';
import { Text } from './Text';

/**
 * No lugar da tela que falhou ao ser desenhada. Sem isto, o site ficaria em branco e o app Android fecharia.
 * As rotas a exportam como `ErrorBoundary`. Não pode depender de provedor: também substitui o layout raiz.
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => logError('app.render', error), [error]);

  return (
    <Screen contentContainerStyle={{ justifyContent: 'center' }}>
      <Card>
        <Text variant="title">Algo deu errado</Text>
        <Text accessibilityRole="alert">
          Não foi possível mostrar esta tela. Essa falha não apaga o que já estava guardado.
        </Text>
        <Button label="Tentar novamente" onPress={() => reopenScreen(retry)} />
      </Card>
    </Screen>
  );
}
