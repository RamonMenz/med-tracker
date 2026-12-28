import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useAccountDeletion } from '@/features/account-deletion/AccountDeletionProvider';
import { useSignOut } from '@/features/auth/useSignOut';
import { listOf } from '@/lib/list-of';

/** A exclusão começou, neste ou em outro aparelho, e ainda não terminou. */
export default function DeleteAccountRoute() {
  const { erased, isWorking, needsIdentity, message, run, confirmIdentity } = useAccountDeletion();
  const { leave, isSigningOut, message: signOutMessage } = useSignOut();
  const isKnown = erased !== null && erased.length > 0;

  return (
    <Screen>
      <Text variant="title">{isWorking ? 'Excluindo a conta' : 'A exclusão da conta não terminou'}</Text>
      <Card>
        <Text accessibilityLiveRegion="polite">
          {isKnown
            ? `Já apagado do servidor: ${listOf(erased)}.`
            : 'Ainda não há confirmação do que foi apagado do servidor.'}
        </Text>
        <Text>
          {isWorking
            ? 'Mantenha o app aberto até terminar.'
            : 'Continue para apagar o que falta, inclusive a conta de acesso. Enquanto isso, a conta não guarda mais nada.'}
        </Text>
      </Card>
      {message ? <Feedback tone="notice" message={message} /> : null}
      <Button
        label={needsIdentity ? 'Confirmar com o Google' : 'Continuar a exclusão'}
        size="lg"
        loading={isWorking}
        disabled={isSigningOut}
        onPress={() => void (needsIdentity ? confirmIdentity() : run())}
      />
      <Button
        label="Sair da conta"
        variant="ghost"
        disabled={isWorking}
        loading={isSigningOut}
        onPress={() => void leave()}
      />
      {signOutMessage ? <Feedback tone="notice" message={signOutMessage} /> : null}
    </Screen>
  );
}
