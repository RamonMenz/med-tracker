import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useSession } from '@/features/auth/SessionProvider';

import { forgetTappedReminder, useTappedReminder } from './device-reminders';
import { pathOfTime } from './slot-path';

const SLOT_ROUTE = 'slot/[day]/[time]';

/**
 * Abre as doses do aviso tocado (RF-32). Só na área que exige conta e autorização: até lá, o toque espera.
 * O caminho vem do aviso, e não de um link: com o app encerrado mas nos recentes, o Android repetiria um link antigo.
 */
export function useOpenTappedReminder(): void {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const uid = useSession().user?.uid ?? null;
  const tapped = useTappedReminder();

  useEffect(() => {
    if (tapped === null || uid === null) return;
    function open({ uid: owner, day, slotTime }: NonNullable<typeof tapped>) {
      // Também o de outra conta: guardado, ele voltaria na próxima abertura.
      forgetTappedReminder();
      if (owner !== uid) return;
      const slot = { pathname: '/slot/[day]/[time]', params: { day, time: pathOfTime(slotTime) } } as const;
      // De um aviso para outro, Voltar não passa pelo anterior.
      const current = navigation.getCurrentRoute() as { name: string } | undefined;
      if (current?.name === SLOT_ROUTE) router.replace(slot);
      else router.push(slot);
    }

    if (navigation.isReady()) {
      open(tapped);
      return;
    }
    return navigation.addListener('ready', () => open(tapped));
  }, [tapped, uid, navigation, router]);
}
