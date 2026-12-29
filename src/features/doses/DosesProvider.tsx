import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { addDays } from '@/domain/schedule';
import { useSession } from '@/features/auth/SessionProvider';
import { useLocalNow } from '@/features/clock/useLocalNow';
import type { LocalDay } from '@/types/models';

import { type DosesScope, listenToDoses, listenToOlderDoses } from './doses.repo';
import { type Doses, listenWhenReady } from './listen-when-ready';

/** Hoje e o que veio logo antes. O período é curto por causa da cota de leituras (data-model §6). */
const DAYS_BEFORE_TODAY = 2;

const NOTHING_YET: Doses = { list: null, hasFailed: false };

const DosesContext = createContext<Doses | null>(null);

/** Registros recentes da conta, uma escuta só para o app inteiro. */
export function DosesProvider({ children }: { children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  const fromDay = addDays(useLocalNow().slice(0, 10), -DAYS_BEFORE_TODAY);
  const [received, setReceived] = useState<Doses & { uid: string | null }>({ uid: null, ...NOTHING_YET });

  useEffect(() => {
    if (uid === null) return;
    return listenWhenReady(
      uid,
      (onList, onError) => listenToDoses(uid, fromDay, onList, onError),
      (list) => setReceived({ uid, list, hasFailed: false }),
      () => setReceived((last) => ({ uid, list: last.uid === uid ? last.list : null, hasFailed: true })),
    );
  }, [uid, fromDay]);

  // Na virada do dia, a lista anterior fica até a nova chegar; na troca de conta, não.
  const doses = useMemo(() => (received.uid === uid ? { list: received.list, hasFailed: received.hasFailed } : NOTHING_YET), [received, uid]);
  return <DosesContext value={doses}>{children}</DosesContext>;
}

/** Dentro daqui, `useDoses` lê outros registros, com uma escuta própria. */
function OlderDoses(props: { scope: DosesScope; children: ReactNode }) {
  // Outro período recomeça do zero.
  return <OlderDosesOf key={JSON.stringify(props.scope)} {...props} />;
}

function OlderDosesOf({ scope, children }: { scope: DosesScope; children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  const [firstScope] = useState(scope);
  const [doses, setDoses] = useState(NOTHING_YET);

  useEffect(() => {
    if (uid === null) return;
    return listenWhenReady(
      uid,
      (onList, onError) => listenToOlderDoses(uid, firstScope, onList, onError),
      (list) => setDoses({ list, hasFailed: false }),
      () => setDoses(({ list }) => ({ list, hasFailed: true })),
    );
  }, [uid, firstScope]);

  return <DosesContext value={doses}>{children}</DosesContext>;
}

/** Os registros de um dia. Os recentes já estão carregados. */
export function DosesOfDay({ day, children }: { day: LocalDay; children: ReactNode }) {
  const isRecent = day >= addDays(useLocalNow().slice(0, 10), -DAYS_BEFORE_TODAY);
  return isRecent ? children : <OlderDoses scope={{ from: day, to: day }}>{children}</OlderDoses>;
}

/** Um registro só, procurado primeiro entre os recentes. */
export function DosesWithId({ id, children }: { id: string; children: ReactNode }) {
  const { list, hasFailed } = useDoses();
  const isRecent = list?.items.some((dose) => dose.id === id) ?? !hasFailed;
  // Uma barra no identificador apontaria para outro lugar do banco.
  return isRecent || id === '' || id.includes('/') ? children : <OlderDoses scope={{ id }}>{children}</OlderDoses>;
}

export function useDoses(): Doses {
  const doses = useContext(DosesContext);
  if (doses === null) throw new Error('useDoses precisa do DosesProvider.');
  return doses;
}
