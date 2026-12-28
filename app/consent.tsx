import { useRouter } from 'expo-router';
import { useState } from 'react';

import { DeleteAccountButton } from '@/components/account/DeleteAccountButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { Loading } from '@/components/ui/Loading';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useSignOut } from '@/features/auth/useSignOut';
import { useConsent } from '@/features/privacy/ConsentProvider';
import { useAcceptConsent } from '@/features/privacy/useAcceptConsent';
import { CONSENT_TEXT } from '@/lib/legal';

export default function ConsentRoute() {
  const router = useRouter();
  const { serverAnswer, askAgain } = useConsent();
  const { acceptConsent, isSaving, message: acceptMessage } = useAcceptConsent();
  const { requestSignOut, dialog: signOutDialog, isSigningOut, message: signOutMessage } = useSignOut();
  // Começa desmarcada: autorização já marcada não é autorização.
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const message = acceptMessage ?? signOutMessage;

  if (serverAnswer === 'waiting') return <Loading />;

  if (serverAnswer === 'noResponse') {
    return (
      <Screen>
        <Text variant="title">O servidor não respondeu</Text>
        <Text>Não deu para conferir se você já autorizou o uso dos seus dados. Verifique a conexão.</Text>
        <Button label="Tentar de novo" size="lg" onPress={() => void askAgain()} />
        <Button label="Sair da conta" variant="ghost" loading={isSigningOut} onPress={() => void requestSignOut()} />
        {signOutMessage ? <Feedback tone="notice" message={signOutMessage} /> : null}
        <ConfirmDialog {...signOutDialog} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Text variant="title">Sua autorização para guardar os dados</Text>
      <Card>
        <Text>
          O app guarda o que você registrar: nome dos remédios, quantidades, horários, doses e observações. São dados
          sobre a sua saúde.
        </Text>
        <Text>
          Eles servem para mostrar seus registros e lembrar dos horários. Não são vendidos nem usados para anúncios.
        </Text>
        <Button label="Ler a política de privacidade" variant="secondary" onPress={() => router.push('/privacy')} />
      </Card>
      <Checkbox label={CONSENT_TEXT} isChecked={isAuthorized} onChange={setIsAuthorized} disabled={isSaving} />
      <Button
        label="Continuar"
        size="lg"
        disabled={!isAuthorized || isSigningOut}
        loading={isSaving}
        onPress={() => void acceptConsent()}
      />
      <Button
        label="Não autorizo"
        variant="ghost"
        disabled={isSaving}
        loading={isSigningOut}
        onPress={() => setIsDeclining(true)}
      />
      {message ? <Feedback tone="notice" message={message} /> : null}
      <DeleteAccountButton disabled={isSaving || isSigningOut} />
      <ConfirmDialog
        visible={isDeclining}
        title="Sair sem autorizar?"
        message="Sem a autorização, o app não pode guardar seus remédios e não funciona. Você pode voltar quando quiser."
        confirmLabel="Sair da conta"
        cancelLabel="Voltar"
        onCancel={() => setIsDeclining(false)}
        onConfirm={() => {
          setIsDeclining(false);
          void requestSignOut();
        }}
      />
      <ConfirmDialog {...signOutDialog} />
    </Screen>
  );
}
