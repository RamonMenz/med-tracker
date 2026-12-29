import { onSnapshot, type Query } from 'firebase/firestore';

import { readConfirmedCopy, writeConfirmedCopy } from '@/features/offline/confirmed-copy';
import { type CollectionList, listenToCollection } from '@/features/offline/listen-to-collection';

jest.mock('firebase/firestore', () => ({ onSnapshot: jest.fn(() => () => undefined) }));
jest.mock('@/features/offline/confirmed-copy', () => ({ readConfirmedCopy: jest.fn(), writeConfirmedCopy: jest.fn(async () => undefined) }));

/** O que o SDK avisa: os documentos e se vieram do servidor. */
const snapshot = (ids: string[], fromCache: boolean) => ({
  docs: ids.map((id) => ({ id, data: () => ({ id }), metadata: { hasPendingWrites: false } })),
  metadata: { fromCache, hasPendingWrites: false },
});

async function listen(copy: { id: string }[] | null, hasCopy?: boolean) {
  jest.mocked(readConfirmedCopy).mockResolvedValue(copy as never);
  const lists: CollectionList<{ id: string }>[] = [];
  listenToCollection({ uid: 'pessoa', name: 'doses', source: {} as Query, hasCopy, parse: (id) => ({ id }) }, (list) => lists.push(list), jest.fn());
  await Promise.resolve();
  const announce = jest.mocked(onSnapshot).mock.calls.at(-1)?.[2] as unknown as (next: ReturnType<typeof snapshot>) => void;
  const last = () => {
    const list = lists.at(-1);
    return list && { ids: list.items.map(({ id }) => id), isConfirmed: list.isConfirmed };
  };
  return { announce, last };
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
