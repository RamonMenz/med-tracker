import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/features/auth/SessionProvider';

import { forgetTappedReminder, useTappedReminder } from './device-reminders';
import { recentlyOpened, rememberOpened } from './recently-opened';
import { pathOfTime } from './slot-path';

const SLOT_ROUTE = 'slot/[day]/[time]';

function subscribeToAppState(onChange: () => void) {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}
const isInBackground = () => AppState.currentState === 'background';

/**
 * Abre as doses do aviso tocado (RF-32). Só na área que exige conta e autorização: até lá, o toque espera.
 * O caminho vem do aviso, e não de um link: com o app encerrado mas nos recentes, o Android repetiria um link antigo.
 */
export function useOpenTappedReminder(): void {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const uid = useSession().user?.uid ?? null;
  const tapped = useTappedReminder();
  // O toque chega antes de o app voltar à frente. Se o Android for recriar a tela, a que está aberta agora vai sumir com ele.
  const mustWait = useSyncExternalStore(subscribeToAppState, isInBackground, () => false);

  const isNewTree = useRef(true);

  useEffect(() => {
    if (uid === null || mustWait) return;
    // O Android pode recriar a tela também depois de o aviso abrir, e a nova começa em outro lugar (visto no Android 10).
    const reminder = tapped ?? (isNewTree.current ? recentlyOpened() : null);
    if (reminder === null) {
      isNewTree.current = false;
      return;
    }
    function open({ uid: owner, day, slotTime }: NonNullable<typeof tapped>) {
      isNewTree.current = false;
      // Também o de outra conta: guardado, ele voltaria na próxima abertura.
      if (tapped !== null) forgetTappedReminder();
      if (owner !== uid) return;
      if (tapped !== null) rememberOpened(tapped);
      const slot = { pathname: '/slot/[day]/[time]', params: { day, time: pathOfTime(slotTime) } } as const;
      // De um aviso para outro, Voltar não passa pelo anterior.
      const current = navigation.getCurrentRoute() as { name: string } | undefined;
      if (current?.name === SLOT_ROUTE) router.replace(slot);
      else router.push(slot);
    }

    if (navigation.isReady()) {
      open(reminder);
      return;
    }
    return navigation.addListener('ready', () => open(reminder));
  }, [tapped, uid, mustWait, navigation, router]);
}
