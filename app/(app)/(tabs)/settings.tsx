import { DeleteAccountButton } from '@/components/account/DeleteAccountButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useSession } from '@/features/auth/SessionProvider';
import { useSignOut } from '@/features/auth/useSignOut';

/** Por enquanto, só a conta. As outras opções entram na T-604. */
export default function SettingsRoute() {
  const { user } = useSession();
  const { requestSignOut, dialog, isSigningOut, message } = useSignOut();

  return (
    <Screen isTab>
      <Text variant="title">Ajustes</Text>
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
