import { collection, doc, documentId, orderBy, query, type QueryConstraint, type Unsubscribe, where } from 'firebase/firestore';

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

/** Um período, com os dois dias incluídos (`null`: sem limite), de um remédio ou de todos; ou um registro só. */
export type DosesScope = { from: LocalDay | null; to: LocalDay | null; medicationId?: string } | { id: string };

const isWithin = (scope: DosesScope, { id, day, medicationId }: Dose): boolean =>
  'id' in scope
    ? id === scope.id
    : (scope.from === null || day >= scope.from) &&
      (scope.to === null || day <= scope.to) &&
      (scope.medicationId === undefined || medicationId === scope.medicationId);

const constraintsOf = (scope: DosesScope): QueryConstraint[] =>
  'id' in scope
    ? [where(documentId(), '==', scope.id)]
    : [
        ...(scope.from === null ? [] : [where('day', '>=', scope.from)]),
        ...(scope.to === null ? [] : [where('day', '<=', scope.to)]),
        // A ordem é a do índice composto. Sem ela, o servidor pediria outro, e o emulador não avisa (T-704).
        ...(scope.medicationId === undefined ? [] : [where('medicationId', '==', scope.medicationId), orderBy('day', 'desc')]),
      ];

function listen(
  uid: string,
  scope: DosesScope,
  hasCopy: boolean,
  onList: (list: DosesList) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const firestore = currentFirestore();
  let received: DosesList | null = null;

  const publish = () => {
    if (received === null) return;
    // A cópia do aparelho pode ser de quando o período começava antes.
    const items = withPending(received.items, pendingDoses(firestore)).filter((dose) => isWithin(scope, dose));
    onList({ ...received, items });
  };
  const source = query(collection(firestore, dosesCollectionPath(uid)), ...constraintsOf(scope));
  const stops = [
    listenToCollection({ uid, name: 'doses', source, hasCopy, parse: parseDose }, (list) => { received = list; publish(); }, onError),
    watchPendingDoses(publish),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}

/** Os registros de `fromDay` em diante: primeiro o que o aparelho tem guardado, depois o que o servidor disser. */
export const listenToDoses = (
  uid: string,
  fromDay: LocalDay,
  onList: (list: DosesList) => void,
  onError: (error: unknown) => void,
): Unsubscribe => listen(uid, { from: fromDay, to: null }, true, onList, onError);

/** Registros mais antigos. Não ficam guardados no aparelho: sem internet, o Android só mostra os recentes. */
export const listenToOlderDoses = (
  uid: string,
  scope: DosesScope,
  onList: (list: DosesList) => void,
  onError: (error: unknown) => void,
): Unsubscribe => listen(uid, scope, false, onList, onError);
