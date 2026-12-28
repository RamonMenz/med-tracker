import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { useAccountDeletion } from '@/features/account-deletion/AccountDeletionProvider';

/** Pede a confirmação e começa. Com a exclusão começada, a tela passa a ser app/delete-account.tsx. */
export function DeleteAccountButton({ disabled = false }: { disabled?: boolean }) {
  const { run, confirmIdentity, isWorking, needsIdentity, message } = useAccountDeletion();
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <>
      <Button
        label="Excluir minha conta"
        variant="ghost"
        disabled={disabled}
        loading={isWorking}
        onPress={() => setIsConfirming(true)}
      />
      {message ? <Feedback tone="notice" message={message} /> : null}
      {needsIdentity ? (
        <Button label="Confirmar com o Google" disabled={isWorking} onPress={() => void confirmIdentity()} />
      ) : null}
      <ConfirmDialog
        visible={isConfirming}
        title="Excluir a conta para sempre?"
        message="Seus remédios, horários, doses, o registro da autorização e a conta de acesso serão apagados do servidor e deste aparelho. Não dá para desfazer."
        confirmLabel="Excluir para sempre"
        isDestructive
        onCancel={() => setIsConfirming(false)}
        onConfirm={() => {
          setIsConfirming(false);
          void run();
        }}
      />
    </>
  );
}
