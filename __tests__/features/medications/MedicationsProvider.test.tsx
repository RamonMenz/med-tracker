import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { SessionProvider } from '@/features/auth/SessionProvider';
import { listenToMedications, type MedicationsList } from '@/features/medications/medications.repo';
import { MedicationsProvider, useMedications } from '@/features/medications/MedicationsProvider';
import { type Refusal, resumeUnsentWrites, watchRefusals } from '@/features/offline/unsent-writes';

import { announceUser } from '../../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

const LIST: MedicationsList = { medications: [], schedules: [], isConfirmed: false, unreadableCount: 0, isPartial: false };
const wrapper = ({ children }: { children: ReactNode }) => (
  <SessionProvider>
    <MedicationsProvider>{children}</MedicationsProvider>
  </SessionProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

test('reenvia o que não subiu antes de listar, e a lista de uma conta não passa para outra', async () => {
  let finishResuming: () => void = () => undefined;
  jest.mocked(resumeUnsentWrites).mockImplementationOnce(() => new Promise((resolve) => { finishResuming = resolve; }));
  const stop = jest.fn();
  jest.mocked(listenToMedications).mockReturnValueOnce(stop);

  const { result } = await renderHook(() => useMedications(), { wrapper });
  expect(resumeUnsentWrites).not.toHaveBeenCalled();
  await announceUser('pessoa');
  expect(resumeUnsentWrites).toHaveBeenCalledWith('pessoa');
  expect(listenToMedications).not.toHaveBeenCalled();
  await act(async () => finishResuming());
  await act(async () => jest.mocked(listenToMedications).mock.calls[0]?.[1](LIST));
  expect(result.current.list).toBe(LIST);

  await announceUser('outra');
  expect(stop).toHaveBeenCalledTimes(1);
  expect(result.current.list).toBeNull();
  expect(jest.mocked(listenToMedications).mock.calls[1]?.[0]).toBe('outra');
});

test('leitura recusada: avisa e mantém o que já estava na tela', async () => {
  const { result } = await renderHook(() => useMedications(), { wrapper });
  await announceUser('pessoa');
  const [, onList, onError] = jest.mocked(listenToMedications).mock.calls[0] ?? [];
  await act(async () => {
    onList?.(LIST);
    onError?.(new Error('texto interno'));
  });
  expect(result.current).toMatchObject({ list: LIST, hasFailed: true });
});

test('gravação recusada fica à mostra até ser dispensada', async () => {
  const { result } = await renderHook(() => useMedications(), { wrapper });
  const refuse = jest.mocked(watchRefusals).mock.calls[0]?.[0] as (refusal: Refusal) => void;
  const [first, second]: Refusal[] = [{ reason: 'medicationGone', dose: null }, { reason: 'kept', dose: null }];
  await act(async () => { refuse(first as Refusal); refuse(second as Refusal); });
  expect(result.current.refusals).toEqual([first, second]);
  await act(async () => result.current.dismissRefusals());
  expect(result.current.refusals).toEqual([]);
});
