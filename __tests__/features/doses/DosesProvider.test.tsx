import { act, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { SessionProvider } from '@/features/auth/SessionProvider';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { type DosesList, listenToDoses, listenToOlderDoses } from '@/features/doses/doses.repo';
import { DosesOfDay, DosesProvider, useDoses } from '@/features/doses/DosesProvider';
import { resumeUnsentWrites } from '@/features/offline/unsent-writes';

import { announceUser } from '../../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/clock/useLocalNow', () => ({ useLocalNow: jest.fn(() => '2027-01-01T23:59') }));

const listen = jest.mocked(listenToDoses);
const LIST: DosesList = { items: [], isConfirmed: false, unreadableCount: 0, isPartial: false };
const wrapper = ({ children }: { children: ReactNode }) => (
  <SessionProvider>
    <DosesProvider>{children}</DosesProvider>
  </SessionProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('reenvia antes de listar, troca o período na virada do dia sem esvaziar a tela, e não mistura contas', async () => {
  const stop = jest.fn();
  listen.mockReturnValue(stop);
  let finishResuming: () => void = () => undefined;
  jest.mocked(resumeUnsentWrites).mockImplementationOnce(() => new Promise((resolve) => { finishResuming = resolve; }));
  const { result, rerender } = await renderHook(() => useDoses(), { wrapper });
  await announceUser('pessoa');
  expect(listen).not.toHaveBeenCalled();
  await act(async () => finishResuming());
  expect(listen.mock.calls.map(([uid, fromDay]) => [uid, fromDay])).toEqual([['pessoa', '2026-12-30']]);
  await act(async () => listen.mock.calls[0]?.[2](LIST));
  expect(result.current).toEqual({ list: LIST, hasFailed: false });

  jest.mocked(useLocalNow).mockReturnValue('2027-01-02T00:00');
  await rerender(undefined);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(listen.mock.calls[1]?.slice(0, 2)).toEqual(['pessoa', '2026-12-31']);
  expect(result.current.list).toBe(LIST);

  await announceUser('outra');
  expect(stop).toHaveBeenCalledTimes(2);
  expect(result.current.list).toBeNull();
});

test('leitura recusada: avisa e mantém o que já estava na tela', async () => {
  const { result } = await renderHook(() => useDoses(), { wrapper });
  await announceUser('pessoa');
  const [, , onList, onError] = listen.mock.calls.at(-1) ?? [];
  await act(async () => onList?.(LIST));
  await act(async () => onError?.(new Error('texto interno')));
  expect(result.current).toEqual({ list: LIST, hasFailed: true });
});

test('um dia antigo tem escuta própria, e trocar de dia não deixa à vista os registros do anterior', async () => {
  jest.mocked(useLocalNow).mockReturnValue('2027-01-02T00:00');
  const seen: (DosesList | null)[] = [];
  const Reader = () => {
    seen.push(useDoses().list);
    return null;
  };
  const showing = (day: string) => <DosesOfDay day={day}><Reader /></DosesOfDay>;
  const listenToOlder = jest.mocked(listenToOlderDoses);
  const stop = jest.fn();
  listenToOlder.mockReturnValue(stop);
  const { rerender } = await render(showing('2026-12-30'), { wrapper });
  await announceUser('pessoa');
  await act(async () => listenToOlder.mock.calls[0]?.[2](LIST));
  expect(seen.at(-1)).toBe(LIST);

  await rerender(showing('2026-12-29'));
  expect(seen.at(-1)).toBeNull();
  expect(stop).toHaveBeenCalledTimes(1);
  expect(listenToOlder.mock.calls.map(([, scope]) => scope)).toEqual([{ from: '2026-12-30', to: '2026-12-30' }, { from: '2026-12-29', to: '2026-12-29' }]);

  // Os três dias recentes já estão carregados.
  await rerender(showing('2026-12-31'));
  expect(listenToOlder).toHaveBeenCalledTimes(2);
});
