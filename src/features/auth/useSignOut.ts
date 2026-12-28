import { useState } from 'react';

import type { ConfirmDialogProps } from '@/components/ui/ConfirmDialog';
import { logError } from '@/lib/logger';

import { eraseLocalAccountData } from './eraseLocalAccountData';
import { useSession } from './SessionProvider';
import { signOut } from './signOut';
import { findUnsent, type UnsentKind } from './unsent.repo';

/** "remédios, horários e doses". O motor do app no Android não tem `Intl.ListFormat`. */
const listOf = (items: string[]) => items.join(', ').replace(/, ([^,]*)$/, ' e $1');

function unsentMessage(kinds: UnsentKind[]): string {
  const what =
    kinds.length > 0
      ? `Ainda não chegaram ao servidor: ${listOf(kinds)}.`
      : 'Algumas mudanças ainda não chegaram ao servidor.';
  return `${what} Se você sair agora, isso será apagado e não poderá ser recuperado. Para não perder, conecte-se à internet e espere um pouco antes de sair.`;
}

/** Sair apaga o que o aparelho guarda da conta. Se houver algo não enviado, pergunta antes. */
export function useSignOut() {
  const { user } = useSession();
  const [unsent, setUnsent] = useState<UnsentKind[] | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function leave(): Promise<void> {
    setUnsent(null);
    setIsSigningOut(true);
    try {
      await signOut();
      // A conta já saiu. O que sobrar é apagado quando outra entrar (ConsentProvider).
      await eraseLocalAccountData().catch((error: unknown) => logError('auth.eraseLocalData', error));
    } catch (error) {
      logError('auth.signOut', error);
      setMessage('Não foi possível sair. Tente de novo.');
    }
    setIsSigningOut(false);
  }

  async function requestSignOut(): Promise<void> {
    setMessage(null);
    setIsSigningOut(true);
    const found = user === null ? null : await findUnsent(user.uid);
    setIsSigningOut(false);
    if (found === null) await leave();
    else setUnsent(found);
  }

  const dialog: ConfirmDialogProps = {
    visible: unsent !== null,
    title: 'Há registros não enviados',
    message: unsentMessage(unsent ?? []),
    confirmLabel: 'Sair e perder',
    cancelLabel: 'Continuar no app',
    isDestructive: true,
    onConfirm: () => void leave(),
    onCancel: () => setUnsent(null),
  };

  return { requestSignOut, dialog, isSigningOut, message };
}
