import { act, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { acceptTap } from '@/features/doses/accept-tap';
import { recordDose } from '@/features/doses/doses.repo';
import { forgetTappedReminder, useTappedReminder } from '@/features/reminders/device-reminders';
import { rememberOpened } from '@/features/reminders/recently-opened';
import type { TappedReminder } from '@/features/reminders/reminder-sync';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { announceUser } from '../../test-utils/session';
import { A, answer, answerDoses, answerOlder, button, doses, listOf, medication, moveClock, open, record, startDay, tab, taken } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/doses/accept-tap', () => ({ acceptTap: jest.fn(() => true) }));

const DOUBT = 'Em dúvida sobre uma dose sem registro? Fale com seu médico ou farmacêutico, ou veja a bula.';
const B = version({ medicationId: 'B', times: ['08:00'] });
const BOTH = listOf([medication('B', 'Remédio B'), medication('A', 'Remédio A')], [A, B]);

/** O último toque num aviso, como a biblioteca o guarda. */
const device = { tapped: null as TappedReminder | null, listeners: new Set<() => void>() };
function setTapped(tapped: TappedReminder | null) {
  device.tapped = tapped;
  device.listeners.forEach((listener) => listener());
}
const tapReminder = (slotTime: string, day = '2026-12-28', uid = 'pessoa') => act(async () => setTapped({ uid, day, slotTime }));
function setAppState(state: AppStateStatus) {
  AppState.currentState = state;
  const listeners = jest.mocked(AppState.addEventListener).mock.calls.filter(([name]) => name === 'change');
  return act(async () => listeners.forEach(([, listener]) => listener(state)));
}
const title = () => screen.getAllByRole('header')[0]?.props.children;
const SLOT = 'Doses do horário';

beforeEach(async () => {
  await startDay();
  device.tapped = null;
  rememberOpened(null);
  jest.mocked(acceptTap).mockReturnValue(true);
  jest.mocked(forgetTappedReminder).mockImplementation(() => setTapped(null));
  jest.mocked(useTappedReminder).mockImplementation(() =>
    useSyncExternalStore(
      (listener) => {
        device.listeners.add(listener);
        return () => device.listeners.delete(listener);
      },
      () => device.tapped,
    ),
  );
});
afterEach(() => {
  AppState.currentState = 'active';
  jest.useRealTimers();
});

describe('tocar no aviso', () => {
  it('com o app fechado, abre só as doses daquele horário, e um toque registra (RF-32, META-1)', async () => {
    device.tapped = { uid: 'pessoa', day: '2026-12-28', slotTime: '08:00' };
    await moveClock(2026, 11, 28, 8, 5);
    const result = await open('/', BOTH, doses());
    expect(title()).toBe(SLOT);
    expect(screen.getByText('segunda, 28/12/2026, 08:00')).toBeOnTheScreen();
    expect(screen.queryByText('23:50')).toBeNull();
    expect(button('Tomei todos, 08:00')).toBeOnTheScreen();
    expect(button('Tomei, Remédio B, 08:00')).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);

    await userEvent.press(button('Tomei, Remédio A, 08:00'));
    expect(jest.mocked(recordDose).mock.calls.map(([, dose]) => [dose.medicationId, dose.day, dose.slotTime, dose.status])).toEqual([['A', '2026-12-28', '08:00', 'taken']]);
    // Atendido uma vez só: voltar leva a Hoje, e não ao mesmo aviso.
    expect(forgetTappedReminder).toHaveBeenCalledTimes(1);
    await userEvent.press(button('Voltar'));
    expect(title()).toBe('Hoje');
  });

  it('no dia seguinte, mostra as doses de ontem, com a data', async () => {
    await open('/', BOTH, doses(record('2026-12-27', 1, taken(2026, 11, 27, 23, 55))));
    await tapReminder('23:50', '2026-12-27');
    expect(title()).toBe(SLOT);
    expect(screen.getByText('domingo, 27/12/2026, 23:50')).toBeOnTheScreen();
    expect(screen.getByText('Tomada às 23:55')).toBeOnTheScreen();
    expect(screen.queryByText(DOUBT)).toBeNull();
  });

  it('de dias atrás, busca os registros daquele dia', async () => {
    await open('/', BOTH, doses());
    await tapReminder('08:00', '2026-12-20');
    expect(screen.getAllByText('Carregando o registro…')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Tomei/ })).toBeNull();
    await answerOlder({ from: '2026-12-20', to: '2026-12-20' }, doses(record('2026-12-20', 0, { status: 'skipped', note: null })));
    expect(screen.getByText('Pulada')).toBeOnTheScreen();
    expect(screen.getByText('Sem registro')).toBeOnTheScreen();
    expect(screen.getByText(DOUBT)).toBeOnTheScreen();
  });

  it('com outra tela aberta, volta para ela; de um aviso para outro, sem passar pelo anterior', async () => {
    await open('/', BOTH, doses());
    await userEvent.press(tab('Remédios'));
    await tapReminder('08:00');
    await tapReminder('23:50');
    expect(screen.getByText('segunda, 28/12/2026, 23:50')).toBeOnTheScreen();
    // O mesmo aviso repetido, no dia seguinte.
    await tapReminder('23:50');
    await userEvent.press(button('Voltar'));
    expect(title()).toBe('Remédios');
  });

  it('a pergunta aberta na tela de baixo não fica por cima, e continua lá na volta', async () => {
    await open('/', BOTH, doses());
    await userEvent.press(button('Tomei, Remédio B, 08:00'));
    expect(screen.getByText('Quando você tomou?')).toBeOnTheScreen();
    await tapReminder('23:50');
    // No aparelho, o diálogo é outra janela: cobrir a tela dele não o esconde.
    expect(screen.queryByText('Quando você tomou?', { includeHiddenElements: true })).toBeNull();
    await userEvent.press(button('Voltar'));
    expect(screen.getByText('Quando você tomou?')).toBeOnTheScreen();
  });

  it('em segundo plano, espera o app voltar: se o Android recriar a tela, é a nova que atende', async () => {
    const old = await open('/', BOTH, doses());
    await setAppState('background');
    await tapReminder('08:00');
    expect(title()).toBe('Hoje');
    expect(device.tapped).not.toBeNull();
    await old.unmount();
    await open('/medications', BOTH, doses());
    await setAppState('active');
    expect(screen.getByText('segunda, 28/12/2026, 08:00')).toBeOnTheScreen();
    expect(device.tapped).toBeNull();
  });

  it('se o Android recriar a tela logo depois de abrir, a nova abre o mesmo aviso, uma vez só', async () => {
    const old = await open('/', BOTH, doses());
    await tapReminder('08:00');
    expect(title()).toBe(SLOT);
    await old.unmount();
    await open('/medications', BOTH, doses());
    expect(screen.getByText('segunda, 28/12/2026, 08:00')).toBeOnTheScreen();
    await userEvent.press(button('Voltar'));
    expect(title()).toBe('Remédios');
  });

  it('de outra conta, não abre nada, nem depois', async () => {
    await open('/', BOTH, doses());
    await tapReminder('08:00', '2026-12-28', 'outra');
    expect(title()).toBe('Hoje');
    expect(device.tapped).toBeNull();
  });

  it('sem conta, espera a entrada: só o dono do aviso vê as doses', async () => {
    device.tapped = { uid: 'pessoa', day: '2026-12-28', slotTime: '08:00' };
    await open('/', null, null);
    await announceUser(null);
    await tapReminder('08:00');
    expect(screen.queryByText(SLOT)).toBeNull();
    expect(device.tapped).not.toBeNull();
    await announceUser('pessoa');
    await answer(BOTH);
    await answerDoses(doses());
    expect(title()).toBe(SLOT);
  });
});

it('horário que saiu da agenda: só diz isso quando o servidor confirmou', async () => {
  await open('/slot/2026-12-28/0930', { ...BOTH, isConfirmed: false }, doses());
  expect(screen.queryByText('Nenhuma dose prevista neste horário.')).toBeNull();
  await answer(BOTH);
  expect(screen.getByText('Nenhuma dose prevista neste horário.')).toBeOnTheScreen();
});

it('a dose de amanhã abre, depois de uma viagem para oeste', async () => {
  await open('/slot/2026-12-29/0800', BOTH, doses());
  expect(screen.getAllByText('Prevista')).toHaveLength(2);
});

it.each(['2026-12-30/0800', '2026-02-30/0800', 'nada/0800', '2026-12-28/2400', '2026-12-28/08:00', '2026-12-28/8'])('endereço sem horário válido (%s): diz isso, sem quebrar', async (path) => {
  await open(`/slot/${path}`, BOTH, doses());
  expect(screen.getByText('Este horário não está disponível aqui.')).toBeOnTheScreen();
  await userEvent.press(button('Voltar'));
  expect(title()).toBe('Hoje');
});
