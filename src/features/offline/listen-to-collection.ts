import { onSnapshot, type Query, type QuerySnapshot, type Unsubscribe } from 'firebase/firestore';

import { logError } from '@/lib/logger';

import { type CopiedDocument, readConfirmedCopy, writeConfirmedCopy } from './confirmed-copy';

/** `isPending`: ainda não chegou ao servidor. */
export type Listed<Item> = Item & { isPending: boolean };

export interface CollectionList<Item> {
  items: Listed<Item>[];
  /**
   * `false`: é o que este aparelho tem; o servidor ainda não respondeu, ou deixou de responder com o app aberto.
   * Nos dois casos, outro aparelho pode ter gravado algo que aqui não se vê (SEG-08).
   */
  isConfirmed: boolean;
  /** Documentos que esta versão do app não sabe ler. */
  unreadableCount: number;
  /** Sem cópia no aparelho nem resposta do servidor: só está aqui o que ainda não subiu, e a lista vazia não diz nada. */
  isPartial: boolean;
}

interface CollectionToListen<Item> {
  uid: string;
  /** Nome da cópia no aparelho. */
  name: 'medications' | 'schedules' | 'doses';
  source: Query;
  /** `false`: sem a cópia no aparelho, que é só dos dados que o app precisa mostrar ao abrir sem internet. */
  hasCopy?: boolean;
  parse: (id: string, value: unknown) => Item;
}

/** Os documentos de uma consulta: primeiro o que o aparelho tem guardado, depois o que o servidor disser. */
export function listenToCollection<Item extends { id: string }>(
  { uid, name, source, hasCopy = true, parse }: CollectionToListen<Item>,
  onList: (list: CollectionList<Item>) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  /** `undefined` enquanto o aparelho não responde. */
  let copy: CopiedDocument[] | null | undefined = hasCopy ? undefined : null;
  let snapshot: QuerySnapshot | null = null;
  let hasAnswered = false;
  let isActive = true;
  let lastSaved = '';
  /** Os que não mudaram desde a última lista. O SDK entrega sempre a lista inteira, e ler tudo de novo trava a tela. */
  const known = new Map<string, Listed<Item>>();

  const publish = () => {
    // Sem cópia e sem nada do SDK, não dá para dizer que a lista está vazia.
    if (!hasAnswered && (copy === undefined || (copy === null && snapshot === null))) return;
    const documents = new Map<string, { fields: () => object; isPending: boolean }>();
    // Depois da primeira resposta do servidor, o SDK tem tudo na memória, e a cópia não vale mais.
    const isMixed = !hasAnswered && copy !== null;
    if (isMixed) for (const fields of copy ?? []) documents.set(fields.id, { fields: () => fields, isPending: false });
    for (const document of snapshot?.docs ?? []) {
      const copied = documents.get(document.id)?.fields();
      // Sem a estimativa, a data do servidor seria `null` até a confirmação, e o registro sumiria da tela.
      const fields = () => ({ ...copied, ...document.data({ serverTimestamps: 'estimate' }) });
      documents.set(document.id, { fields, isPending: document.metadata.hasPendingWrites });
    }

    let unreadableCount = 0;
    const items = [...documents].flatMap(([id, { fields, isPending }]) => {
      const same = known.get(id);
      if (same) return [same];
      try {
        const item = { ...parse(id, fields()), isPending };
        if (!isMixed) known.set(id, item);
        return [item];
      } catch (error) {
        logError(`offline.parse.${name}`, error);
        unreadableCount += 1;
        return [];
      }
    });
    onList({ items, isConfirmed: snapshot !== null && !snapshot.metadata.fromCache, unreadableCount, isPartial: !hasAnswered && copy === null });

    if (!hasCopy || snapshot === null || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
    const content = JSON.stringify(items);
    if (content === lastSaved) return;
    lastSaved = content;
    void writeConfirmedCopy(uid, name, items);
  };

  const unsubscribe = onSnapshot(
    source,
    { includeMetadataChanges: true },
    (next) => {
      snapshot = next;
      hasAnswered ||= !next.metadata.fromCache;
      for (const change of next.docChanges({ includeMetadataChanges: true })) known.delete(change.doc.id);
      publish();
    },
    onError,
  );
  if (hasCopy) {
    void readConfirmedCopy(uid, name).then((stored) => {
      copy = stored;
      if (isActive && !hasAnswered) publish();
    });
  }
  return () => {
    isActive = false;
    unsubscribe();
  };
}
