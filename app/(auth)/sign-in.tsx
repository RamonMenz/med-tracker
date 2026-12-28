import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useAccountDeletion } from '@/features/account-deletion/AccountDeletionProvider';
import { useGoogleSignIn } from '@/features/auth/useGoogleSignIn';
import { APP_NAME } from '@/lib/app-info';
import { NOT_MEDICAL_ADVICE } from '@/lib/legal';

export default function SignInRoute() {
  const { signIn, isSigningIn, message } = useGoogleSignIn();
  const { ending } = useAccountDeletion();

  return (
    <Screen contentContainerStyle={{ justifyContent: 'center' }}>
      <View className="gap-2">
        <Text variant="title">{APP_NAME}</Text>
        <Text>Seus remédios, seus horários e o registro de cada dose.</Text>
      </View>
      {ending === 'deleted' ? (
        <Feedback
          tone="success"
          message="Conta excluída. Seus dados e a conta de acesso foram apagados do servidor, e a cópia deste aparelho também."
        />
      ) : null}
      {ending === 'unfinished' ? (
        <Feedback
          tone="notice"
          message="Você saiu da conta. Se a exclusão dela não terminou, entre com a mesma conta para continuar."
        />
      ) : null}
      <Button label="Entrar com o Google" size="lg" onPress={() => void signIn()} loading={isSigningIn} />
      {message ? <Feedback tone="notice" message={message} /> : null}
      <Text variant="caption">{NOT_MEDICAL_ADVICE}</Text>
    </Screen>
  );
}
