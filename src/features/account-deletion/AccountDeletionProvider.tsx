import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { eraseLocalAccountData } from '@/features/auth/eraseLocalAccountData';
import { useSession } from '@/features/auth/SessionProvider';
import { SIGN_IN_MESSAGES } from '@/features/auth/sign-in-result';
import { signInWithGoogle } from '@/features/auth/signInWithGoogle';
import { signOut } from '@/features/auth/signOut';
import { useConsent } from '@/features/privacy/ConsentProvider';
import { errorCode, logError } from '@/lib/logger';

import { watchDeletionMarker } from './account-deletion.repo';
import { deleteAccount, NEEDS_IDENTITY_CODE } from './deleteAccount';
import { eraseDeletionProgress, readDeletionProgress, writeDeletionProgress } from './deletion-progress.storage';
import type { DeletionStep } from './deletion-steps';

interface AccountState {
  uid: string;
  /** O que o servidor já confirmou como apagado. `null`: a exclusão não começou. */
  erased: DeletionStep[] | null;
  needsIdentity: boolean;
  message: string | null;
}

interface AccountDeletion extends Pick<AccountState, 'erased' | 'needsIdentity' | 'message'> {
  /** Até o aparelho dizer se há uma exclusão pela metade. */
  isLoading: boolean;
  isWorking: boolean;
  /** Como a exclusão deixou a conta, para a tela de entrada dizer. */
  ending: 'deleted' | 'unfinished' | null;
  run: () => Promise<void>;
  confirmIdentity: () => Promise<void>;
}

// O Firestore Lite usa `unknown` quando o pedido não chega ao servidor.
const NO_RESPONSE_CODES = ['timeout', 'unavailable', 'unknown', 'deadline-exceeded', 'auth/network-request-failed'];

/** A conta não existe mais, por exemplo porque outro aparelho terminou a exclusão. Em parte dos casos o SDK não sai sozinho. */
const LOST_ACCESS_CODES = [
  'auth/user-token-expired',
  'auth/invalid-refresh-token',
  'auth/invalid-user-token',
  'auth/user-not-found',
];

function failureMessage(error: unknown, isMarked: boolean): string {
  const code = errorCode(error) ?? '';
  if (code === NEEDS_IDENTITY_CODE) {
    const why = 'Por segurança, o Google precisa confirmar que é você antes de excluir a conta.';
    return isMarked ? why : `${why} Nada foi apagado ainda.`;
  }
  if (NO_RESPONSE_CODES.includes(code)) {
    return isMarked
      ? 'O servidor não respondeu. Verifique a conexão e continue a exclusão.'
      : 'Para excluir a conta, é preciso estar conectado à internet. Nada foi apagado.';
  }
  return isMarked
    ? 'Não foi possível terminar a exclusão. Tente de novo.'
    : 'Não foi possível excluir a conta. Nada foi apagado. Tente de novo.';
}

const AccountDeletionContext = createContext<AccountDeletion | null>(null);

export function AccountDeletionProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { isLoading: isConsentLoading, serverAnswer } = useConsent();
  const uid = user?.uid ?? null;
  const [state, setState] = useState<AccountState | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [ending, setEnding] = useState<AccountDeletion['ending']>(null);
  const account = state !== null && state.uid === uid ? state : null;

  /** Conta com exclusão começada, para saber dela depois que a pessoa sai. */
  const markedUid = useRef<string | null>(null);

  const update = useCallback((target: string, change: (current: AccountState) => Partial<AccountState>) => {
    setState((current) => (current?.uid === target ? { ...current, ...change(current) } : current));
  }, []);

  const setMarked = useCallback(
    (target: string) => {
      markedUid.current = target;
      update(target, ({ erased }) => ({ erased: erased ?? [] }));
    },
    [update],
  );

  useEffect(() => {
    if (uid === null) return;
    let isActive = true;
    void readDeletionProgress().then((stored) => {
      if (!isActive) return;
      const erased = stored?.uid === uid ? stored.erased : null;
      if (erased !== null) markedUid.current = uid;
      setState({ uid, erased, needsIdentity: false, message: null });
      setEnding(null);
    });
    return () => {
      isActive = false;
      setState(null);
      if (markedUid.current !== uid) return;
      // A conta acabou ou perdeu o acesso, aqui ou em outro aparelho: nada dela espera mais por ela.
      markedUid.current = null;
      setEnding('unfinished');
      eraseLocalAccountData()
        .then(eraseDeletionProgress)
        .catch((error: unknown) => logError('accountDeletion.eraseLocal', error));
    };
  }, [uid]);

  // Depois do `ConsentProvider`, que pode trocar a instância do banco ao abrir a conta e a cada nova pergunta.
  const watchedUid = account !== null && !isConsentLoading ? uid : null;
  useEffect(() => {
    if (watchedUid === null) return;
    return watchDeletionMarker(watchedUid, () => setMarked(watchedUid));
  }, [watchedUid, serverAnswer, setMarked]);

  const erasedBefore = account?.erased;
  const run = useCallback(async () => {
    if (user === null) return;
    let erased = erasedBefore ?? null;
    const remember = async (next: DeletionStep[]) => {
      erased = next;
      setMarked(user.uid);
      update(user.uid, () => ({ erased: next }));
      await writeDeletionProgress({ uid: user.uid, erased: next });
    };

    setIsWorking(true);
    update(user.uid, () => ({ needsIdentity: false, message: null }));
    try {
      await deleteAccount(user, {
        onMarked: () => remember(erased ?? []),
        onErased: (step) => remember([...new Set([...(erased ?? []), step])]),
      });
      // A sessão pode acabar antes ou depois desta linha. Nos dois casos, o aviso que fica é este.
      markedUid.current = null;
      setEnding('deleted');
      await eraseDeletionProgress().catch((error: unknown) => logError('accountDeletion.eraseProgress', error));
      // No Android, a próxima entrada deixa escolher a conta do Google.
      await signOut().catch((error: unknown) => logError('accountDeletion.signOut', error));
    } catch (error) {
      logError('accountDeletion.run', error);
      update(user.uid, () => ({
        needsIdentity: errorCode(error) === NEEDS_IDENTITY_CODE,
        message: failureMessage(error, erased !== null),
      }));
      if (LOST_ACCESS_CODES.includes(errorCode(error) ?? '')) {
        setEnding('unfinished');
        await signOut().catch((failure: unknown) => logError('accountDeletion.signOut', failure));
      }
    }
    setIsWorking(false);
  }, [user, erasedBefore, setMarked, update]);

  const confirmIdentity = useCallback(async () => {
    if (user === null) return;
    setIsWorking(true);
    // Direto no toque: depois de uma espera, o navegador bloquearia a janela do Google.
    const result = await signInWithGoogle(user);
    if (result === 'signedIn') return run();
    if (result !== 'cancelled') update(user.uid, () => ({ message: SIGN_IN_MESSAGES[result] }));
    setIsWorking(false);
  }, [user, run, update]);

  const isLoading = uid !== null && account === null;
  const deletion = useMemo(
    () => ({
      isLoading,
      isWorking,
      ending,
      run,
      confirmIdentity,
      erased: account?.erased ?? null,
      needsIdentity: account?.needsIdentity ?? false,
      message: account?.message ?? null,
    }),
    [isLoading, isWorking, ending, run, confirmIdentity, account],
  );
  return <AccountDeletionContext value={deletion}>{children}</AccountDeletionContext>;
}

export function useAccountDeletion(): AccountDeletion {
  const deletion = useContext(AccountDeletionContext);
  if (deletion === null) throw new Error('useAccountDeletion precisa do AccountDeletionProvider.');
  return deletion;
}
