import { act } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { type DoseOutcome, recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { type DosesList, type DosesScope, listenToDoses, listenToOlderDoses } from '@/features/doses/doses.repo';
import { listenToMedications, type MedicationsList } from '@/features/medications/medications.repo';
import type { ExpectedDose, Schedule } from '@/types/models';

import { version } from './schedules';
import { announceUser, prepareDeviceOf } from './session';

// Para os testes que abrem o app em Hoje.

export const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
export const tab = (name: string) => screen.getByRole('tab', { name });
export const button = (name: string) => screen.getByRole('button', { name });
export const NOW = new Date(2026, 11, 28, 10, 0);

export const medication = (id: string, name: string): MedicationsList['medications'][number] => ({
  id, name, note: null, status: 'active', createdAt: NOW, updatedAt: NOW, isPending: false,
});
export const A = version({ medicationId: 'A', times: ['08:00', '23:50'] });
export const listOf = (medications: MedicationsList['medications'], schedules: Schedule[]): MedicationsList => ({
  medications, schedules: schedules.map((item) => ({ ...item, isPending: false })), isConfirmed: true, unreadableCount: 0, isPartial: false,
});
export const LIST = listOf([medication('A', 'Remédio A')], [A]);
export const doses = (...items: DosesList['items']): DosesList => ({ items, isConfirmed: true, unreadableCount: 0, isPartial: false });

export function record(day: string, index: number, outcome: DoseOutcome): DosesList['items'][number] {
  const expected = expectedDoses([A], day, ZONE)[index] as ExpectedDose;
  return { ...recordOf(expected, 'Remédio A', ZONE, outcome), createdAt: NOW, updatedAt: NOW, isPending: false };
}
export const taken = (...date: [number, number, number, number, number]): DoseOutcome => ({ status: 'taken', takenAt: new Date(...date), note: null });
export const YESTERDAY = [record('2026-12-27', 0, taken(2026, 11, 27, 8, 0)), record('2026-12-27', 1, { status: 'skipped', note: null })];

/** Relógio em 28/12/2026 às 10:00 e uma conta com a autorização dada. Só a data é falsa: os temporizadores são de verdade. */
export async function startDay() {
  jest.clearAllMocks();
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'],
  });
  await prepareDeviceOf('pessoa');
}

export async function open(url: string, medications: MedicationsList | null, records: DosesList | null) {
  const result = await renderRouter('./app', { initialUrl: url });
  await announceUser('pessoa');
  if (medications) await answer(medications);
  if (records) await answerDoses(records);
  return result;
}
export const answer = (list: MedicationsList) => act(async () => jest.mocked(listenToMedications).mock.calls.at(-1)?.[1](list));
export const answerDoses = (list: DosesList) => act(async () => jest.mocked(listenToDoses).mock.calls.at(-1)?.[2](list));
/** Responde à última escuta de um dia, de um período ou de um registro antigo. */
export const answerOlder = (scope: DosesScope, list: DosesList | Error) =>
  act(async () => {
    const [, , onList, onError] = jest.mocked(listenToOlderDoses).mock.calls.filter(([, asked]) => JSON.stringify(asked) === JSON.stringify(scope)).at(-1) ?? [];
    if (onList === undefined) throw new Error(`Ninguém pediu ${JSON.stringify(scope)}.`);
    if (list instanceof Error) onError?.(list);
    else onList(list);
  });
/** O relógio anda, e o app volta a ser usado. */
export async function moveClock(...date: [number, number, number, number, number]) {
  jest.setSystemTime(new Date(...date));
  const listeners = jest.mocked(AppState.addEventListener).mock.calls.filter(([name]) => name === 'change');
  await act(async () => listeners.forEach(([, listener]) => listener('active')));
}
export const textsInOrder = (...texts: string[]) => {
  const all = screen.getAllByText(/./).map((element) => element.props.children);
  return texts.map((text) => all.indexOf(text));
};
