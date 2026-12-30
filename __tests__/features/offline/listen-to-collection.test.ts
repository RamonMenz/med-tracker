import { onSnapshot, type Query } from 'firebase/firestore';

import { readConfirmedCopy, writeConfirmedCopy } from '@/features/offline/confirmed-copy';
import { type CollectionList, listenToCollection } from '@/features/offline/listen-to-collection';

jest.mock('firebase/firestore', () => ({ onSnapshot: jest.fn(() => () => undefined) }));
jest.mock('@/features/offline/confirmed-copy', () => ({ readConfirmedCopy: jest.fn(), writeConfirmedCopy: jest.fn(async () => undefined) }));

/** O que o SDK avisa: os documentos, se vieram do servidor e quais mudaram. */
const snapshot = (ids: string[], fromCache: boolean, changed = ids) => ({
  docs: ids.map((id) => ({ id, data: () => ({ id }), metadata: { hasPendingWrites: false } })),
  metadata: { fromCache, hasPendingWrites: false },
  docChanges: () => changed.map((id) => ({ doc: { id } })),
});

async function listen(copy: { id: string }[] | null, hasCopy?: boolean, parse = (id: string) => ({ id })) {
  jest.mocked(readConfirmedCopy).mockResolvedValue(copy as never);
  const lists: CollectionList<{ id: string }>[] = [];
  listenToCollection({ uid: 'pessoa', name: 'doses', source: {} as Query, hasCopy, parse }, (list) => lists.push(list), jest.fn());
  await Promise.resolve();
  const announce = jest.mocked(onSnapshot).mock.calls.at(-1)?.[2] as unknown as (next: ReturnType<typeof snapshot>) => void;
  const last = () => {
    const list = lists.at(-1);
    return list && { ids: list.items.map(({ id }) => id), isConfirmed: list.isConfirmed };
  };
  return { announce, last, lists };
}

beforeEach(() => jest.clearAllMocks());

it('se o servidor deixa de responder com o app aberto, a lista deixa de ser confirmada, até ele voltar', async () => {
  const { announce, last } = await listen(null);
  announce(snapshot(['a'], true));
  expect(writeConfirmedCopy).not.toHaveBeenCalled();
  announce(snapshot(['a'], false));
  expect(last()).toEqual({ ids: ['a'], isConfirmed: true });
  announce(snapshot(['a'], true));
  expect(last()).toEqual({ ids: ['a'], isConfirmed: false });
  announce(snapshot(['a', 'b'], false));
  expect(last()).toEqual({ ids: ['a', 'b'], isConfirmed: true });
});

it('sem cópia no aparelho, a lista é parcial até o servidor responder; com cópia, mesmo vazia, não é', async () => {
  const without = await listen(null);
  without.announce(snapshot([], true));
  without.announce(snapshot(['a'], false));
  without.announce(snapshot(['a'], true));
  expect(without.lists.map(({ isPartial }) => isPartial)).toEqual([true, false, false]);
  const { announce, lists } = await listen([]);
  announce(snapshot([], true));
  expect(lists.map(({ isPartial }) => isPartial)).toEqual([false, false]);
});

it('depois da primeira resposta, o que foi apagado não volta da cópia do aparelho', async () => {
  const { announce, last } = await listen([{ id: 'apagado' }, { id: 'a' }]);
  expect(last()).toEqual({ ids: ['apagado', 'a'], isConfirmed: false });
  announce(snapshot(['a'], false));
  announce(snapshot(['a'], true));
  expect(last()).toEqual({ ids: ['a'], isConfirmed: false });
  expect(jest.mocked(writeConfirmedCopy).mock.calls).toEqual([['pessoa', 'doses', [expect.objectContaining({ id: 'a' })]]]);
});

it('sem cópia no aparelho: não mistura a dos dados recentes nem grava por cima dela', async () => {
  const { announce, last } = await listen([{ id: 'recente' }], false);
  expect(last()).toBeUndefined();
  announce(snapshot(['antigo'], true));
  expect(last()).toEqual({ ids: ['antigo'], isConfirmed: false });
  announce(snapshot(['antigo'], false));
  expect(last()).toEqual({ ids: ['antigo'], isConfirmed: true });
  expect(readConfirmedCopy).not.toHaveBeenCalled();
  expect(writeConfirmedCopy).not.toHaveBeenCalled();
});

it('com a lista já carregada, só o que mudou é lido de novo; o resto continua o mesmo objeto', async () => {
  const parse = jest.fn((id: string) => ({ id }));
  const { announce, last, lists } = await listen(null, false, parse);
  announce(snapshot(['a', 'b', 'c'], true));
  parse.mockClear();
  // O servidor confirma sem mudar nada; depois, uma muda, outra entra e outra sai.
  announce(snapshot(['a', 'b', 'c'], false, []));
  announce(snapshot(['a', 'b', 'nova'], false, ['b', 'nova', 'c']));
  expect(parse.mock.calls.map(([id]) => id)).toEqual(['b', 'nova']);
  expect(last()).toEqual({ ids: ['a', 'b', 'nova'], isConfirmed: true });
  const [first, , third] = lists;
  expect(third?.items[0]).toBe(first?.items[0]);
  expect(third?.items[1]).not.toBe(first?.items[1]);
});

it('o que foi lido junto com a cópia do aparelho é lido de novo quando o servidor responde', async () => {
  const parse = jest.fn((id: string) => ({ id }));
  const { announce } = await listen([{ id: 'a' }], true, parse);
  announce(snapshot(['a'], true));
  parse.mockClear();
  announce(snapshot(['a'], false, []));
  expect(parse).toHaveBeenCalledTimes(1);
});
