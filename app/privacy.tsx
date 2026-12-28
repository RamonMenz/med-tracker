import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useEntry } from '@/features/entry/useEntry';
import { PRIVACY_CONTROLLER, PRIVACY_POLICY_VERSION, privacyPolicy } from '@/lib/legal';

const isDraft = !PRIVACY_CONTROLLER.name || !PRIVACY_CONTROLLER.contact;
const [year, month, day] = PRIVACY_POLICY_VERSION.split('-');

/** Aberta a todos, sem conta: na Web, este é o endereço público da política. */
export default function PrivacyRoute() {
  const router = useRouter();
  const entry = useEntry() ?? '/';

  return (
    <Screen>
      <Text variant="title">Política de privacidade</Text>
      <Text variant="caption">{`Versão de ${day}/${month}/${year}`}</Text>
      {isDraft ? <Feedback tone="notice" message="Rascunho: falta informar o responsável e o contato." /> : null}
      {privacyPolicy(PRIVACY_CONTROLLER).map(({ title, paragraphs }) => (
        <View key={title} className="gap-2">
          <Text variant="section">{title}</Text>
          {paragraphs.map((paragraph) => (
            <Text key={paragraph}>{paragraph}</Text>
          ))}
        </View>
      ))}
      <Button
        label="Voltar"
        variant="secondary"
        onPress={() => (router.canGoBack() ? router.back() : router.replace(entry))}
      />
    </Screen>
  );
}
