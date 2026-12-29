import { collection, doc, query, type Unsubscribe, where } from 'firebase/firestore';

import { type CollectionList, type Listed, listenToCollection } from '@/features/offline/listen-to-collection';
import { type PendingDose, pendingDoses, saveWrites, watchPendingDoses } from '@/features/offline/unsent-writes';
import { dosesCollectionPath } from '@/lib/firestore-paths';
import { currentFirestore } from '@/services/firebase';
import type { Dose, DoseInput, LocalDay } from '@/types/models';

import { parseDose, parseDoseInput } from './dose.schema';

/** As situações ainda não confirmadas já aparecem, com `isPending`. */
export type DosesList = CollectionList<Dose>;

/** Para "se necessário": a dose prevista já tem o identificador dela. */
export const newDoseId = (uid: string): string => doc(collection(currentFirestore(), dosesCollectionPath(uid))).id;

/** Se a dose já tiver registro no servidor, vale o de lá, e `watchRefusals` avisa se ele disser outra coisa. */
export async function recordDose(uid: string, dose: DoseInput, now: Date): Promise<void> {
  await saveWrites(uid, [{ collection: 'doses', id: dose.id, kind: 'create', data: parseDoseInput(dose, now) }]);
}

/** Situação, hora e observação; em "se necessário", também o dia. O resto não muda. */
export async function correctDose(uid: string, dose: DoseInput, now: Date): Promise<void> {
  await saveWrites(uid, [{ collection: 'doses', id: dose.id, kind: 'change', data: parseDoseInput(dose, now) }]);
}

/** Também serve para desfazer. */
export const eraseDose = (uid: string, doseId: string): Promise<void> =>
  saveWrites(uid, [{ collection: 'doses', id: doseId, kind: 'delete' }]);

function withPending(doses: Listed<Dose>[], pending: PendingDose[]): Listed<Dose>[] {
  const byId = new Map(doses.map((dose) => [dose.id, dose]));
  for (const { write, savedAt } of pending) {
    if (write.kind === 'delete') byId.delete(write.id);
    else byId.set(write.id, { createdAt: byId.get(write.id)?.createdAt ?? savedAt, updatedAt: savedAt, ...write.data, isPending: true });
  }
  return [...byId.values()];
}

/** Os registros de `fromDay` em diante: primeiro o que o aparelho tem guardado, depois o que o servidor disser. */
export function listenToDoses(
  uid: string,
  fromDay: LocalDay,
  onList: (list: DosesList) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const firestore = currentFirestore();
  let received: DosesList | null = null;

  const publish = () => {
    if (received === null) return;
    // A cópia do aparelho pode ser de quando o período começava antes.
    const items = withPending(received.items, pendingDoses(firestore)).filter(({ day }) => day >= fromDay);
    onList({ ...received, items });
  };
  const source = query(collection(firestore, dosesCollectionPath(uid)), where('day', '>=', fromDay));
  const stops = [
    listenToCollection({ uid, name: 'doses', source, parse: parseDose }, (list) => { received = list; publish(); }, onError),
    watchPendingDoses(publish),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
