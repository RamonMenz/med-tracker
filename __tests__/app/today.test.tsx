import { act, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';

import { type DoseOutcome, recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { type DosesList, listenToDoses } from '@/features/doses/doses.repo';
import { listenToMedications, type MedicationsList } from '@/features/medications/medications.repo';
import type { ExpectedDose, Schedule } from '@/types/models';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { announceUser, prepareDeviceOf } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const button = (name: string) => screen.getByRole('button', { name });
const NOW = new Date(2026, 11, 28, 10, 0);

const medication = (id: string, name: string): MedicationsList['medications'][number] => ({
  id, name, note: null, status: 'active', createdAt: NOW, updatedAt: NOW, isPending: false,
});
const A = version({ medicationId: 'A', times: ['08:00', '23:50'] });
const listOf = (medications: MedicationsList['medications'], schedules: Schedule[]): MedicationsList => ({
  medications, schedules: schedules.map((item) => ({ ...item, isPending: false })), isConfirmed: true, unreadableCount: 0,
});
const LIST = listOf([medication('A', 'Remédio A')], [A]);
const doses = (...items: DosesList['items']): DosesList => ({ items, isConfirmed: true, unreadableCount: 0 });

function record(day: string, index: number, outcome: DoseOutcome): DosesList['items'][number] {
  const expected = expectedDoses([A], day, ZONE)[index] as ExpectedDose;
  return { ...recordOf(expected, 'Remédio A', ZONE, outcome), createdAt: NOW, updatedAt: NOW, isPending: false };
}
const taken = (...date: [number, number, number, number, number]): DoseOutcome => ({ status: 'taken', takenAt: new Date(...date), note: null });
const YESTERDAY = [record('2026-12-27', 0, taken(2026, 11, 27, 8, 0)), record('2026-12-27', 1, { status: 'skipped', note: null })];

beforeEach(async () => {
  jest.clearAllMocks();
  // Só a data: os temporizadores continuam de verdade.
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'],
  });
  await prepareDeviceOf('pessoa');
});
afterEach(() => jest.useRealTimers());

async function open(url: string, medications: MedicationsList | null, records: DosesList | null) {
  const result = await renderRouter('./app', { initialUrl: url });
  await announceUser('pessoa');
  if (medications) await answer(medications);
  if (records) await answerDoses(records);
  return result;
}
const answer = (list: MedicationsList) => act(async () => jest.mocked(listenToMedications).mock.calls.at(-1)?.[1](list));
const answerDoses = (list: DosesList) => act(async () => jest.mocked(listenToDoses).mock.calls.at(-1)?.[2](list));
/** O relógio anda, e o app volta a ser usado. */
async function moveClock(...date: [number, number, number, number, number]) {
  jest.setSystemTime(new Date(...date));
  const listeners = jest.mocked(AppState.addEventListener).mock.calls.filter(([name]) => name === 'change');
  await act(async () => listeners.forEach(([, listener]) => listener('active')));
}
const textsInOrder = (...texts: string[]) => {
  const all = screen.getAllByText(/./).map((element) => element.props.children);
  return texts.map((text) => all.indexOf(text));
};

describe('Hoje', () => {
  it('mostra as doses por horário, com a situação em texto, e os "se necessário" num grupo próprio', async () => {
    const list = listOf([medication('A', 'Remédio A'), medication('B', 'Remédio B')], [A, version({ medicationId: 'B', kind: 'asNeeded', times: [], doseLabel: '20 gotas' })]);
    const result = await open('/', list, doses(...YESTERDAY, record('2026-12-28', 0, taken(2026, 11, 28, 8, 10))));
    expect(screen.getAllByRole('header').map(({ props }) => props.children)).toEqual(['Hoje', '08:00', '23:50', 'Se necessário']);
    expect(screen.getByText('segunda, 28/12/2026')).toBeOnTheScreen();
    const positions = textsInOrder('08:00', 'Tomada às 08:10', '23:50', 'Prevista', 'Se necessário', 'Remédio B', '20 gotas');
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions).not.toContain(-1);
    // Um por horário: o remédio de horário fixo não entra no grupo "se necessário".
    expect(screen.getAllByText('Remédio A')).toHaveLength(2);
    expect(screen.queryByText(/ontem/i)).toBeNull();
    expect(auditAccessibility(result)).toEqual([]);
  });

  it('carregando, sem resposta do servidor e sem registro são diferentes', async () => {
    await open('/', null, null);
    expect(screen.getByText('Carregando…')).toBeOnTheScreen();
    await answer(LIST);
    expect(screen.getAllByText('Carregando o registro…')).toHaveLength(2);
    await answerDoses({ ...doses(), isConfirmed: false });
    expect(screen.getByText('Sem registro neste aparelho')).toBeOnTheScreen();
    expect(screen.getByText(/^Mostrando o que está guardado neste aparelho\./)).toBeOnTheScreen();
    expect(screen.queryByText('Sem registro')).toBeNull();
    expect(screen.queryByText(/^Ontem/)).toBeNull();
    await answerDoses(doses());
    expect(screen.getByText('Sem registro')).toBeOnTheScreen();
    expect(screen.queryByText(/guardado neste aparelho/)).toBeNull();
    await answerDoses({ ...doses(), unreadableCount: 1 });
    expect(screen.getAllByText('Situação desconhecida')).toHaveLength(2);
    expect(screen.getByText(/^Parte dos registros não pôde ser lida\./)).toBeOnTheScreen();
  });

  it('leitura recusada: diz isso, não mostra o erro interno e não afirma que falta registro', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await open('/', LIST, doses());
    await act(async () => jest.mocked(listenToDoses).mock.calls.at(-1)?.[3](new Error('texto interno')));
    expect(screen.getAllByText('Situação desconhecida')).toHaveLength(2);
    expect(screen.getByText(/^Não foi possível ler todos os seus dados\./)).toBeOnTheScreen();
    expect(screen.queryByText(/texto interno/)).toBeNull();
  });

  it('só diz que não há remédio ou dose quando o servidor confirmou', async () => {
    const none = listOf([], []);
    await open('/', { ...none, isConfirmed: false }, doses());
    expect(screen.queryByText('Nenhum remédio cadastrado.')).toBeNull();
    await answer({ ...none, unreadableCount: 1 });
    expect(screen.queryByText('Nenhum remédio cadastrado.')).toBeNull();
    await answer(none);
    expect(screen.getByText('Nenhum remédio cadastrado.')).toBeOnTheScreen();
    await answer(listOf([medication('A', 'Remédio A')], [version({ medicationId: 'A', effectiveFrom: '2027-01-02T00:00' })]));
    expect(screen.getByText('Nenhuma dose prevista para hoje.')).toBeOnTheScreen();
    await userEvent.press(button('Remédios'));
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
  });

  it('as doses de ontem sem registro viram uma linha, abaixo das de hoje, que leva ao dia', async () => {
    const result = await open('/', LIST, doses(...YESTERDAY.slice(0, 1)));
    expect(screen.getByText('Ontem, 1 dose ficou sem registro.')).toBeOnTheScreen();
    const [slot, line] = textsInOrder('23:50', 'Ontem, 1 dose ficou sem registro.') as [number, number];
    expect(slot).toBeLessThan(line);
    await answer({ ...LIST, isConfirmed: false });
    expect(screen.queryByText(/^Ontem/)).toBeNull();
    await answer(LIST);
    await answerDoses(doses());
    expect(screen.getByText('Ontem, 2 doses ficaram sem registro.')).toBeOnTheScreen();
    await userEvent.press(button('Ver as doses de ontem'));
    expect(screen.getByRole('header', { name: 'Doses do dia' })).toBeOnTheScreen();
    expect(screen.getByText('domingo, 27/12/2026')).toBeOnTheScreen();
    expect(screen.getAllByText('Sem registro')).toHaveLength(2);
    expect(auditAccessibility(result)).toEqual([]);
    await userEvent.press(button('Voltar'));
    expect(screen.getByRole('header', { name: 'Hoje' })).toBeOnTheScreen();
  });

  it('à meia-noite, com o app aberto, mostra o novo dia, e a dose da noite fica no anterior (B-04)', async () => {
    await open('/', LIST, doses(...YESTERDAY, record('2026-12-28', 0, taken(2026, 11, 28, 8, 0))));
    await moveClock(2026, 11, 28, 23, 59);
    expect(screen.getByText('Sem registro')).toBeOnTheScreen();
    await moveClock(2026, 11, 29, 0, 0);
    expect(screen.getByText('terça, 29/12/2026')).toBeOnTheScreen();
    expect(screen.getAllByText('Prevista')).toHaveLength(2);
    expect(screen.getByText('Ontem, 1 dose ficou sem registro.')).toBeOnTheScreen();
    await answerDoses(doses(record('2026-12-28', 0, taken(2026, 11, 28, 8, 0)), record('2026-12-28', 1, taken(2026, 11, 29, 0, 10))));
    expect(screen.queryByText(/^Ontem/)).toBeNull();
    expect(screen.getAllByText('Prevista')).toHaveLength(2);
  });
});

it.each(['2026-12-25', '2026-12-29', 'nada', '2026-13-45'])('dia que o app não tem carregado (%s): diz isso, sem quebrar', async (day) => {
  await open(`/history/${day}`, LIST, doses());
  expect(screen.getByText('Este dia não está disponível aqui.')).toBeOnTheScreen();
  await userEvent.press(button('Voltar'));
  expect(screen.getByRole('header', { name: 'Hoje' })).toBeOnTheScreen();
});
