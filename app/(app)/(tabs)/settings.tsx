import { useRouter } from 'expo-router';

import { DeleteAccountButton } from '@/components/account/DeleteAccountButton';
import { ThemeSettings } from '@/components/account/ThemeSettings';
import { ExportHistory } from '@/components/med/ExportHistory';
import { ReminderSettings } from '@/components/reminders/ReminderSettings';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useSession } from '@/features/auth/SessionProvider';
import { useSignOut } from '@/features/auth/useSignOut';
import { NOT_MEDICAL_ADVICE } from '@/lib/legal';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

export default function SettingsRoute() {
  const router = useRouter();
  const { user } = useSession();
  const { requestSignOut, dialog, isSigningOut, message } = useSignOut();

  return (
    <Screen isTab>
      <Text variant="title">Ajustes</Text>
      <Card>
        <Text variant="section">Lembretes</Text>
        <ReminderSettings />
      </Card>
      <Card>
        <Text variant="section">Aparência</Text>
        <ThemeSettings />
      </Card>
      <Card>
        <Text variant="section">Histórico em arquivo</Text>
        <Text>Uma tabela com as doses tomadas, puladas e sem registro, que abre no Excel. Quem receber o arquivo pode ler tudo o que está nele.</Text>
        <ExportHistory />
      </Card>
      <Card>
        <Text variant="section">Sobre o app</Text>
        <Text>{NOT_MEDICAL_ADVICE}</Text>
        <Button label="Rever como funciona" variant="secondary" onPress={() => router.push('/how-it-works')} />
        <Button label="Política de privacidade" variant="secondary" onPress={() => router.push('/privacy')} />
      </Card>
      <Card>
        <Text variant="section">Conta</Text>
        {user?.email ? <Text>{`Você entrou como ${user.email}.`}</Text> : null}
        <Text>Ao sair, os dados da conta são apagados deste aparelho e continuam guardados no servidor.</Text>
        <Button label="Sair da conta" variant="secondary" loading={isSigningOut} onPress={() => void requestSignOut()} />
        {message ? <Feedback tone="notice" message={message} /> : null}
      </Card>
      <Card>
        <Text variant="section">Excluir a conta</Text>
        <Text>Apaga para sempre tudo o que o app guarda sobre você. É preciso internet.</Text>
        <DeleteAccountButton disabled={isSigningOut} />
      </Card>
      <ConfirmDialog {...dialog} />
    </Screen>
  );
}
