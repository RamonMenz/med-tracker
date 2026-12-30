import { act, renderHook } from '@testing-library/react-native';

import { eraseMarkedMedication } from '@/features/medications/medication-deletion.repo';
import type { MedicationsList } from '@/features/medications/medications.repo';
import { useMedicationDeletion } from '@/features/medications/useMedicationDeletion';

import { version } from '../../../test-utils/schedules';

const erase = jest.mocked(eraseMarkedMedication);
const medication = (id: string) => ({
  id, name: id, note: null, status: 'deleting' as const, createdAt: new Date(0), updatedAt: new Date(0), isPending: false,
});
const listOf = (...ids: string[]): MedicationsList => ({ medications: ids.map(medication), schedules: [], isConfirmed: true, unreadableCount: 0, isPartial: false });
const wait = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  erase.mockReset().mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

test('a exclusão que falhou é tentada de novo a cada minuto, e um remédio não segura o outro', async () => {
  erase.mockImplementation((_uid, id) => (id === 'A' ? Promise.reject(new Error('texto interno')) : Promise.resolve()));
  const { rerender } = await renderHook(({ list }: { list: MedicationsList }) => useMedicationDeletion('pessoa', list), {
    initialProps: { list: listOf('A', 'B') },
  });
  const ids = () => erase.mock.calls.map(([, id]) => id).join('');
  await wait(0);
  expect(ids()).toBe('AB');

  // O B sumiu do servidor. O A é tentado na hora e depois de um minuto, até dar certo.
  await rerender({ list: listOf('A') });
  await wait(59_000);
  expect(ids()).toBe('ABA');
  erase.mockResolvedValue(undefined);
  await wait(1_000);
  expect(ids()).toBe('ABAA');
  await wait(300_000);
  expect(ids()).toBe('ABAA');
});

test('as agendas de um remédio sendo apagado também saem, e não contam no limite do dia nem viram lembrete', async () => {
  const schedules = ['A', 'B'].map((medicationId) => ({ ...version({ medicationId }), isPending: false }));
  const list = { ...listOf('A'), medications: [medication('A'), { ...medication('B'), status: 'active' as const }], schedules };
  const { result } = await renderHook(() => useMedicationDeletion('pessoa', list));
  expect(result.current.list?.medications.map(({ id }) => id)).toEqual(['B']);
  expect(result.current.list?.schedules.map(({ medicationId }) => medicationId)).toEqual(['B']);
});

test.each(['antes', 'depois'])('fora da conta, nada mais é tentado: a falha chega %s de sair', async (moment) => {
  let fail: () => void = () => undefined;
  erase.mockImplementation(() => new Promise((_resolve, reject) => { fail = () => reject(new Error('texto interno')); }));
  const { unmount } = await renderHook(() => useMedicationDeletion('pessoa', listOf('A')));
  if (moment === 'antes') fail();
  await wait(0);
  await unmount();
  if (moment === 'depois') fail();
  await wait(300_000);
  expect(erase).toHaveBeenCalledTimes(1);
});
