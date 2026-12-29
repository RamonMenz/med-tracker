import { act, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { acceptTap } from '@/features/doses/accept-tap';
import { listenToOlderDoses, recordDose } from '@/features/doses/doses.repo';
import type { MedicationsList } from '@/features/medications/medications.repo';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { announceUser } from '../../test-utils/session';
import { answer, answerDoses, answerOlder, button, doses, listOf, medication, moveClock, open, record, startDay, tab, taken, textsInOrder } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/doses/accept-tap', () => ({ acceptTap: jest.fn(() => true) }));

const NEWEST = { from: '2026-11-29', to: null };
const SECOND = { from: '2026-10-30', to: '2026-11-28' };
const BEFORE_ALL = { from: null, to: '2026-11-28' };
const startingOn = (day: string): MedicationsList =>
  listOf([medication('A', 'Remédio A')], [version({ medicationId: 'A', times: ['08:00', '23:50'], effectiveFrom: `${day}T00:00` })]);
const RECENT = startingOn('2026-12-27');
const headers = () => screen.getAllByRole('header').map(({ props }) => props.children);
const asked = () => jest.mocked(listenToOlderDoses).mock.calls.map(([, scope]) => scope);
const absent = (text: string | RegExp) => expect(screen.queryByText(text)).toBeNull();

beforeEach(async () => {
  await startDay();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(acceptTap).mockReturnValue(true);
});
afterEach(() => jest.useRealTimers());

it('os dias, do mais novo para o mais antigo, com a situação em texto e o começo do histórico dito', async () => {
  const result = await open('/', RECENT, doses());
  expect(asked()).toEqual([]);
  await userEvent.press(tab('Histórico'));
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  await answerOlder(NEWEST, doses(record('2026-12-27', 0, taken(2026, 11, 27, 8, 40)), record('2026-12-28', 0, { status: 'skipped', note: 'enjoo' })));
  expect(headers()).toEqual(['Histórico', 'segunda, 28/12', 'domingo, 27/12']);
  const positions = textsInOrder('08:00: Remédio A, 1 comprimido', 'Pulada', 'Observação: enjoo', 'Tomada às 08:40', '40 min depois do horário', 'Sem registro');
  expect(positions).not.toContain(-1);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  absent('Prevista');
  // Antes da primeira agenda, só para achar registro com o dia corrigido.
  await userEvent.press(button('Mostrar dias mais antigos'));
  await answerOlder(BEFORE_ALL, doses());
  expect(screen.getByText('Não há dias mais antigos.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Mostrar dias mais antigos' })).toBeNull();
  expect(asked()).toEqual([NEWEST, BEFORE_ALL]);
  expect(auditAccessibility(result)).toEqual([]);
});

it('o ano aparece quando não é o atual', async () => {
  await open('/history', startingOn('2026-12-31'), doses());
  await moveClock(2027, 0, 1, 9, 0);
  await answerOlder(NEWEST, doses());
  expect(headers()).toEqual(['Histórico', 'sexta, 01/01', 'quinta, 31/12/2026']);
});

it('uma parte por vez, sem repetir a consulta; meses vazios são pulados', async () => {
  await open('/history', startingOn('2026-08-01'), doses());
  await answerOlder(NEWEST, doses());
  await userEvent.press(button('Mostrar dias mais antigos'));
  await userEvent.press(tab('Histórico'));
  expect(asked()).toEqual([NEWEST, SECOND]);
  expect(screen.queryByRole('button', { name: 'Mostrar dias mais antigos' })).toBeNull();
  await answerOlder(SECOND, doses());
  expect(button('Mostrar dias mais antigos')).toBeOnTheScreen();
  // Sem agenda desde agosto: a parte seguinte já é pedida sozinha.
  await answer(listOf([medication('A', 'Remédio A')], [version({ medicationId: 'A', kind: 'stopped', times: [], effectiveFrom: '2026-10-20T00:00' })]));
  expect(asked()).toEqual([NEWEST, SECOND, { from: '2026-09-30', to: '2026-10-29' }]);
});

it('servidor calado: a lista pode estar incompleta, e "Nenhum registro." só com a confirmação', async () => {
  await open('/history', { ...listOf([], []), isConfirmed: false }, null);
  await answerOlder(NEWEST, { ...doses(), isConfirmed: false });
  expect(screen.getByText('O servidor ainda não respondeu. Esta lista pode estar incompleta.')).toBeOnTheScreen();
  absent('Nenhum registro.');
  await answerOlder(NEWEST, doses());
  absent('Nenhum registro.');
  await answer(listOf([], []));
  await answerOlder(BEFORE_ALL, { ...doses(), unreadableCount: 1 });
  expect(screen.getByText('Parte dos seus dados não pôde ser lida. Esta lista pode estar incompleta.')).toBeOnTheScreen();
  absent('Nenhum registro.');
  await answerOlder(BEFORE_ALL, doses());
  expect(screen.getByText('Nenhum registro.')).toBeOnTheScreen();
  absent(/incompleta/);
});

it('sem o servidor, o que Hoje mostra da cópia do aparelho o Histórico não nega', async () => {
  const copied = { ...doses(record('2026-12-27', 0, taken(2026, 11, 27, 8, 0))), isConfirmed: false };
  await open('/history', { ...RECENT, isConfirmed: false }, copied);
  await answerOlder(NEWEST, { ...doses(), isConfirmed: false });
  expect(screen.getByText('Tomada às 08:00')).toBeOnTheScreen();
  expect(screen.getAllByText('Sem registro neste aparelho')).toHaveLength(2);
});

it('leitura recusada: diz, deixa o que já estava à vista e tenta de novo', async () => {
  const stop = jest.fn();
  jest.mocked(listenToOlderDoses).mockReturnValue(stop);
  await open('/history', startingOn('2026-11-01'), doses());
  await answerOlder(NEWEST, doses());
  await userEvent.press(button('Mostrar dias mais antigos'));
  await answerOlder(SECOND, new Error('texto interno'));
  expect(screen.getByText('Não foi possível ler todos os registros. Esta lista pode estar incompleta.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'segunda, 28/12' })).toBeOnTheScreen();
  absent(/texto interno/);
  await userEvent.press(button('Tentar de novo'));
  expect(asked()).toEqual([NEWEST, SECOND, SECOND]);
  expect(stop).toHaveBeenCalledTimes(1);
  await answerOlder(SECOND, doses());
  absent(/incompleta/);
});

it('um dia antigo abre com os registros dele, também os "se necessário", e dá para registrar', async () => {
  const list = listOf([medication('A', 'Remédio A'), medication('C', 'Remédio C')], [
    version({ medicationId: 'A', times: ['08:00', '23:50'], effectiveFrom: '2026-11-01T00:00' }),
    version({ medicationId: 'C', kind: 'asNeeded', times: [] }),
  ]);
  const extra = { ...record('2026-12-10', 0, taken(2026, 11, 10, 15, 5)), id: 'x', medicationId: 'C', medicationName: 'Remédio C', slotTime: null, scheduledFor: null };
  const day = { from: '2026-12-10', to: '2026-12-10' };
  jest.mocked(recordDose).mockReset().mockResolvedValue(undefined);
  const result = await open('/history', list, doses());
  await answerOlder(NEWEST, doses(extra));
  await userEvent.press(button('Abrir domingo, 27/12/2026'));
  expect(asked()).toEqual([NEWEST]);
  await userEvent.press(button('Voltar'));
  await act(async () => { jest.requireActual<typeof import('expo-router')>('expo-router').router.push('/history/2026-12-10'); });
  expect(screen.getAllByText('Carregando o registro…')).toHaveLength(2);
  await answerOlder(day, doses(extra));
  expect(headers()).toEqual(['Doses do dia', '08:00', '23:50', 'Se necessário']);
  expect(button('Corrigir, Remédio C, Tomada às 15:05')).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);
  await userEvent.press(button('Pular, Remédio A, 08:00'));
  expect(jest.mocked(recordDose).mock.calls.map(([, dose]) => [dose.id, dose.status])).toEqual([['A_2026-12-10_08:00', 'skipped']]);
  await answerOlder(day, doses(extra, record('2026-12-10', 0, { status: 'skipped', note: null })));
  expect(button('Desfazer, Remédio A, 08:00')).toBeOnTheScreen();
  await answerDoses(doses());
  expect(screen.getByText('Pulada')).toBeOnTheScreen();
});

it('outra conta não vê, nem por um instante, o histórico da anterior', async () => {
  const stop = jest.fn();
  jest.mocked(listenToOlderDoses).mockReturnValue(stop);
  await open('/history', RECENT, doses());
  await answerOlder(NEWEST, doses());
  expect(screen.getByRole('header', { name: 'segunda, 28/12' })).toBeOnTheScreen();
  await announceUser('outra');
  absent('segunda, 28/12');
  expect(stop).toHaveBeenCalledTimes(1);
});

describe('filtro por remédio (RF-41)', () => {
  const TWO = listOf([medication('A', 'Remédio A'), medication('B', 'Remédio B')], [
    version({ medicationId: 'A', times: ['08:00'], effectiveFrom: '2026-12-27T00:00' }),
    version({ medicationId: 'B', times: ['09:00'], doseLabel: '5 ml', effectiveFrom: '2026-10-01T00:00' }),
    version({ medicationId: 'B', kind: 'stopped', times: [], doseLabel: '5 ml', effectiveFrom: '2026-11-20T00:00' }),
  ]);
  const showingAll = 'Filtrar por remédio. Mostrando todos os remédios';
  const showingB = 'Filtrar por remédio. Mostrando só Remédio B';
  const onlyB = (scope: { from: string | null; to: string | null }) => ({ ...scope, medicationId: 'B' });
  const option = (name: string | RegExp) => screen.getByRole('radio', { name });

  it('remédio encerrado: só as doses dele, desde o fim do uso, e volta a mostrar todos', async () => {
    const stop = jest.fn();
    jest.mocked(listenToOlderDoses).mockReturnValue(stop);
    const result = await open('/history', TWO, doses());
    await answerOlder(NEWEST, doses());
    expect(headers()).toEqual(['Histórico', 'segunda, 28/12', 'domingo, 27/12']);
    await userEvent.press(button(showingAll));
    expect(option('Todos os remédios')).toBeChecked();
    expect(screen.getAllByRole('radio').map(({ props }) => props.accessibilityLabel)).toEqual([
      'Todos os remédios', 'Remédio A. 1 comprimido. Em uso', 'Remédio B. 5 ml. Uso encerrado',
    ]);
    expect(auditAccessibility(result)).toEqual([]);

    await userEvent.press(option(/^Remédio B/));
    expect(screen.queryByRole('radio')).toBeNull();
    // As doses de antes saem na hora, e a escuta delas termina.
    expect(headers()).toEqual(['Histórico']);
    expect(stop).toHaveBeenCalledTimes(1);
    await answerOlder(onlyB(NEWEST), doses());
    // Sem dose no último mês: a parte anterior vem sozinha.
    await answerOlder(onlyB(SECOND), doses());
    expect(asked()).toEqual([NEWEST, onlyB(NEWEST), onlyB(SECOND)]);
    expect(headers()[1]).toBe('quinta, 19/11');
    expect(screen.getAllByText('09:00: Remédio B, 5 ml').length).toBeGreaterThan(0);
    absent(/Remédio A/);

    await userEvent.press(button(showingB));
    expect(option(/^Remédio B/)).toBeChecked();
    await userEvent.press(option('Todos os remédios'));
    expect(headers()).toEqual(['Histórico']);
    await answerOlder(NEWEST, doses());
    expect(headers()).toEqual(['Histórico', 'segunda, 28/12', 'domingo, 27/12']);
    expect(button(showingAll)).toBeOnTheScreen();
  });

  it('desistir não muda nada; sem dose nem registro, diz que é deste remédio', async () => {
    const list = listOf([...TWO.medications, medication('C', 'Remédio C')], [...TWO.schedules, version({ medicationId: 'C', kind: 'asNeeded', times: [] })]);
    await open('/history', list, doses());
    await userEvent.press(button(showingAll));
    await userEvent.press(button('Cancelar'));
    expect(asked()).toEqual([NEWEST]);
    await userEvent.press(button(showingAll));
    await userEvent.press(option(/^Remédio C/));
    await answerOlder({ ...NEWEST, medicationId: 'C' }, doses());
    await answerOlder({ ...BEFORE_ALL, medicationId: 'C' }, { ...doses(), isConfirmed: false });
    absent(/^Nenhum registro/);
    await answerOlder({ ...BEFORE_ALL, medicationId: 'C' }, doses());
    expect(screen.getByText('Nenhum registro deste remédio.')).toBeOnTheScreen();
  });

  it('remédio apagado em outro aparelho: volta a mostrar todos', async () => {
    await open('/history', TWO, doses());
    await userEvent.press(button(showingAll));
    await userEvent.press(option(/^Remédio B/));
    await answer({ ...TWO, medications: TWO.medications.slice(0, 1), schedules: TWO.schedules.slice(0, 1) });
    expect(asked()).toEqual([NEWEST, onlyB(NEWEST), NEWEST]);
    // Com um remédio só, não há o que filtrar.
    expect(screen.queryByRole('button', { name: /^Filtrar/ })).toBeNull();
  });

  it('sem o servidor, os registros recentes de outro remédio não entram na lista filtrada', async () => {
    const copied = { ...doses(record('2026-12-27', 0, taken(2026, 11, 27, 8, 0))), isConfirmed: false };
    await open('/history', { ...TWO, isConfirmed: false }, copied);
    await answerOlder(NEWEST, { ...doses(), isConfirmed: false });
    expect(screen.getByText('Tomada às 08:00')).toBeOnTheScreen();
    await userEvent.press(button(showingAll));
    await userEvent.press(option(/^Remédio B/));
    await answerOlder(onlyB(NEWEST), { ...doses(), isConfirmed: false });
    absent('Tomada às 08:00');
    expect(headers()).toEqual(['Histórico']);
  });

  it('leitura recusada: tenta de novo só as doses dele', async () => {
    await open('/history', TWO, doses());
    await userEvent.press(button(showingAll));
    await userEvent.press(option(/^Remédio B/));
    await answerOlder(onlyB(NEWEST), new Error('texto interno'));
    await userEvent.press(button('Tentar de novo'));
    expect(asked()).toEqual([NEWEST, onlyB(NEWEST), onlyB(NEWEST)]);
  });
});
