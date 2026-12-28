import { useEffect, useState } from 'react';
import { AppState, Share } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';

import * as proof from '../tools/prova/reminders';

const readStatus = () => ({
  exact: proof.native.canScheduleExactAlarms(),
  journal: proof.native.readJournal(),
});

export default function ProofRoute() {
  const [status, setStatus] = useState(readStatus);
  const [canNotify, setCanNotify] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const refresh = () => setStatus(readStatus());

  useEffect(() => {
    const timer = setInterval(refresh, 5000);
    const subscription = AppState.addEventListener('change', refresh);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  const run = (name: string, action: () => Promise<unknown>) => async () => {
    setRunning(name);
    setFailure('');
    try {
      await action();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Erro desconhecido');
    }
    setRunning(null);
    refresh();
  };
  const test = (label: string, action: () => Promise<unknown>) => (
    <Button label={label} variant="secondary" loading={running === label} disabled={running !== null} onPress={run(label, action)} />
  );

  return (
    <Screen>
      <Text variant="title">Prova de lembretes</Text>
      <Text>{proof.native.device()}</Text>
      {failure ? <Text accessibilityRole="alert">{failure}</Text> : null}
      <Card>
        <Text variant="section">Antes de começar</Text>
        {test(canNotify ? 'Notificações permitidas' : 'Permitir notificações', async () => setCanNotify(await proof.prepare()))}
        <Text>{status.exact ? 'Alarmes exatos: permitidos' : 'Alarmes exatos: não permitidos'}</Text>
        {test('Abrir a permissão de alarmes', async () => proof.native.openExactAlarmSettings())}
      </Card>
      <Card>
        <Text variant="section">1. Dois adiados</Text>
        <Text>
          Toque no botão e feche o app. Em 1 e 2 minutos chegam os avisos do Remédio A e do Remédio B. Em cada um, toque em
          “Lembrar em 3 min”. Os dois devem voltar.
        </Text>
        {test('Começar o teste 1', proof.snoozeTest)}
      </Card>
      <Card>
        <Text variant="section">2. Dose já registrada</Text>
        <Text>Toque no botão e feche o app. Em 4 minutos, só um aviso deve aparecer: “Este deve aparecer”.</Text>
        {test('Começar o teste 2', proof.filterTest)}
      </Card>
      <Card>
        <Text variant="section">3. Mudança de fuso</Text>
        <Text>
          Toque no botão e feche o app. Nas configurações do celular, desligue o fuso automático e escolha um fuso 1 hora à
          frente do seu. Sem abrir o app, dois avisos devem chegar cerca de 5 minutos depois. No fim, ligue o fuso automático.
        </Text>
        {test('Começar o teste 3', proof.timeZoneTest)}
      </Card>
      <Card>
        <Text variant="section">4. Limite de avisos</Text>
        <Text>Toque nos dois, um de cada vez, com o app aberto. Cada um leva alguns segundos.</Text>
        {test('Agendar 400', () => proof.limitTest(400))}
        {test('Agendar 520', () => proof.limitTest(520))}
      </Card>
      <Card>
        <Text variant="section">No fim</Text>
        {test('Compartilhar o resultado', () => Share.share({ message: `${proof.native.device()}\nAlarmes exatos: ${status.exact ? 'sim' : 'não'}\n${proof.native.readJournal()}` }))}
        {test('Cancelar tudo', proof.cancelAll)}
        {test('Relógio adiantado (só emulador)', proof.clockChangeTest)}
      </Card>
      <Text variant="section">Diário</Text>
      <Text selectable>{status.journal || 'Vazio'}</Text>
    </Screen>
  );
}
