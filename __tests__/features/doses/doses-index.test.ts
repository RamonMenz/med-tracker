import { listenToCollection } from '@/features/offline/listen-to-collection';

import indexes from '../../../firestore.indexes.json';

jest.mock('firebase/firestore', () => ({
  collection: () => 'doses',
  where: (field: string, operator: string) => ({ field, operator }),
  orderBy: (field: string, direction: string) => ({ field, direction }),
  query: (_: unknown, ...constraints: object[]) => constraints,
}));
jest.mock('@/services/firebase', () => ({ currentFirestore: () => ({}) }));
jest.mock('@/features/offline/listen-to-collection', () => ({ listenToCollection: jest.fn(() => () => undefined) }));
jest.mock('@/features/offline/unsent-writes', () => ({ watchPendingDoses: () => () => undefined }));

/** O emulador aceita qualquer consulta; o servidor de verdade recusa a que não tem índice (T-704). */
it('a consulta por remédio é a que o índice composto atende: igualdade no primeiro campo, período e ordem no segundo', () => {
  const { listenToOlderDoses } = jest.requireActual<typeof import('@/features/doses/doses.repo')>('@/features/doses/doses.repo');
  listenToOlderDoses('pessoa', { from: '2026-11-29', to: '2026-12-28', medicationId: 'A' }, jest.fn(), jest.fn());
  const constraints = jest.mocked(listenToCollection).mock.calls[0]?.[0].source as unknown as { field: string; operator?: string; direction?: string }[];
  const [equal, sorted] = indexes.indexes[0]?.fields ?? [];
  expect(indexes.indexes).toHaveLength(1);
  expect(constraints.filter(({ operator }) => operator === '==').map(({ field }) => field)).toEqual([equal?.fieldPath]);
  expect(constraints.filter(({ operator }) => operator?.length === 2 && operator !== '==').map(({ field }) => field)).toEqual([sorted?.fieldPath, sorted?.fieldPath]);
  expect(constraints.filter(({ direction }) => direction)).toEqual([{ field: sorted?.fieldPath, direction: sorted?.order === 'DESCENDING' ? 'desc' : 'asc' }]);
});
