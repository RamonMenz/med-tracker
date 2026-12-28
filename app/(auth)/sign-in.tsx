import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useGoogleSignIn } from '@/features/auth/useGoogleSignIn';
import { APP_NAME } from '@/lib/app-info';

export default function SignInRoute() {
  const { signIn, isSigningIn, message } = useGoogleSignIn();

  return (
    <Screen contentContainerStyle={{ justifyContent: 'center' }}>
      <View className="gap-2">
        <Text variant="title">{APP_NAME}</Text>
        <Text>Seus remédios, seus horários e o registro de cada dose.</Text>
      </View>
      <Button label="Entrar com o Google" size="lg" onPress={() => void signIn()} loading={isSigningIn} />
      {message ? <Feedback tone="notice" message={message} /> : null}
      <Text variant="caption">
        O app lembra e registra. Ele não indica remédio nem dose e não substitui o médico ou o farmacêutico.
      </Text>
    </Screen>
  );
}
