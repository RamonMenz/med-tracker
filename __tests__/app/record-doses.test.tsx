import { act, fireEvent, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { acceptTap } from '@/features/doses/accept-tap';
import { type DosesList, eraseDose, newDoseId, recordDose } from '@/features/doses/doses.repo';
import type { DoseInput } from '@/types/models';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { answerDoses, button, doses, listOf, medication, moveClock, NOW, open, record, startDay, taken, YESTERDAY } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
// Só o teste do toque repetido usa o de verdade: os outros tocam mais depressa do que uma pessoa.
jest.mock('@/features/doses/accept-tap', () => ({ acceptTap: jest.fn() }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: jest.fn(() => null) }));

const press = (name: string) => userEvent.press(button(name));
/** Até o minuto: cada toque simulado adianta o relógio alguns milésimos. */
const saved = () =>
  jest.mocked(recordDose).mock.calls.map(([, dose]) => ({ ...dose, takenAt: dose.takenAt && new Date(Math.floor(dose.takenAt.getTime() / 60_000) * 60_000) }));
const picker = () => jest.mocked(jest.requireMock<{ default: jest.Mock }>('@react-native-community/datetimepicker').default);
const absent = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull();

/** O que foi gravado aparece na lista, como faz o repositório. */
async function publish(list: DosesList) {
  const items = [...new Map([...list.items, ...jest.mocked(recordDose).mock.calls.map(([, dose]) => pending(dose))].map((dose) => [dose.id, dose])).values()];
  await answerDoses({ ...list, items });
}
const pending = (dose: DoseInput): DosesList['items'][number] => ({ ...dose, createdAt: NOW, updatedAt: NOW, isPending: true });

const both = (times: string[]) =>
  listOf([medication('A', 'Remédio A'), medication('B', 'Remédio B')], [
    version({ medicationId: 'A', times }),
    version({ medicationId: 'B', times, doseLabel: '5 ml' }),
  ]);

/** Escolhe a hora no relógio do Android, que aqui só avisa o que foi escolhido. */
async function chooseTime(hours: number, minutes: number) {
  await userEvent.press(screen.getByRole('button', { name: /^A que horas, / }));
  await act(async () => picker().mock.calls.at(-1)?.[0].onValueChange(null, new Date(2026, 0, 15, hours, minutes)));
}

beforeEach(async () => {
  await startDay();
  jest.mocked(acceptTap).mockReset().mockReturnValue(true);
  jest.mocked(recordDose).mockReset().mockResolvedValue(undefined);
  jest.mocked(eraseDose).mockReset().mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

describe('Tomei', () => {
  it.each(['09:30', '10:00', '10:30'])('perto do horário (%s), um toque registra com a hora atual, sem pergunta', async (time) => {
    await open('/', both([time]), doses());
    await press(`Tomei, Remédio A, ${time}`);
    expect(saved()).toEqual([expect.objectContaining({ id: `A_2026-12-28_${time}`, medicationName: 'Remédio A', status: 'taken', takenAt: NOW, note: null })]);
    absent('Cancelar');
    await publish(doses());
    expect(screen.getByText('Tomada às 10:00')).toBeOnTheScreen();
    expect(screen.getByText('Pendente de sincronização')).toBeOnTheScreen();
    absent(`Tomei, Remédio A, ${time}`);
    expect(button(`Tomei, Remédio B, ${time}`)).toBeOnTheScreen();
  });

  it('tarde, pergunta quando foi: no horário ou agora, com a diferença escrita', async () => {
    const result = await open('/', both(['07:48']), doses());
    await press('Tomei, Remédio A, 07:48');
    expect(saved()).toEqual([]);
    expect(screen.getByText('Quando você tomou?')).toBeOnTheScreen();
    expect(screen.getByText('Remédio A, 1 comprimido')).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await press('Agora (10:00)');
    expect(saved()).toMatchObject([{ id: 'A_2026-12-28_07:48', takenAt: NOW }]);
    expect(screen.queryByText('Quando você tomou?')).toBeNull();
    await press('Tomei, Remédio B, 07:48');
    await press('No horário (07:48)');
    expect(saved()[1]).toMatchObject({ id: 'B_2026-12-28_07:48', takenAt: new Date(2026, 11, 28, 7, 48) });
    await publish(doses());
    expect(screen.getByText('2 h 12 min depois do horário')).toBeOnTheScreen();
    expect(screen.getByText('Tomada às 07:48')).toBeOnTheScreen();
  });

  it('outro horário: nada vem preenchido, hora que não chegou é recusada, e cancelar não grava', async () => {
    await open('/', both(['08:00']), doses());
    await press('Tomei, Remédio A, 08:00');
    await press('Outro horário');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(button('A que horas, Escolher horário')).toBeOnTheScreen();
    await press('Registrar');
    expect(screen.getByText('Informe a hora.')).toBeOnTheScreen();
    await chooseTime(10, 1);
    await press('Registrar');
    expect(screen.getByText('Essa hora ainda não chegou.')).toBeOnTheScreen();
    await press('Cancelar');
    expect(saved()).toEqual([]);

    await press('Tomei, Remédio A, 08:00');
    await press('Outro horário');
    expect(button('A que horas, Escolher horário')).toBeOnTheScreen();
    await chooseTime(9, 15);
    await press('Registrar');
    expect(saved()).toMatchObject([{ takenAt: new Date(2026, 11, 28, 9, 15), day: '2026-12-28' }]);
  });

  it('cedo, confirma o remédio e o horário previsto antes', async () => {
    await open('/', both(['10:31']), doses());
    await press('Tomei, Remédio A, 10:31');
    expect(screen.getByText('Remédio A, 1 comprimido O horário previsto é 10:31. O registro fica com a hora atual, 10:00.')).toBeOnTheScreen();
    await press('Cancelar');
    expect(saved()).toEqual([]);
    await press('Tomei, Remédio A, 10:31');
    await press('Registrar');
    expect(saved()).toMatchObject([{ id: 'A_2026-12-28_10:31', takenAt: NOW }]);
  });

  it('dose de ontem: mostra os dias e, em outro horário, pede qual foi', async () => {
    await open('/history/2026-12-27', both(['23:50']), doses());
    await press('Tomei, Remédio A, 23:50');
    expect(button('No horário (27/12/2026 às 23:50)')).toBeOnTheScreen();
    expect(button('Agora (28/12/2026 às 10:00)')).toBeOnTheScreen();
    await press('Outro horário');
    expect(screen.getAllByRole('radio').map(({ props }) => props.accessibilityState.checked)).toEqual([false, false]);
    await press('Registrar');
    expect(screen.getByText('Escolha o dia.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('radio', { name: 'segunda, 28/12/2026' }));
    await chooseTime(0, 10);
    await press('Registrar');
    expect(saved()).toMatchObject([{ id: 'A_2026-12-27_23:50', day: '2026-12-27', takenAt: new Date(2026, 11, 28, 0, 10) }]);
  });

  it('logo depois da meia-noite, a dose das 23:50 ainda é registrada com um toque, no dia dela (B-04)', async () => {
    await open('/history/2026-12-28', both(['23:50']), doses());
    await moveClock(2026, 11, 29, 0, 10);
    await press('Tomei, Remédio A, 23:50');
    expect(saved()).toMatchObject([{ day: '2026-12-28', takenAt: new Date(2026, 11, 29, 0, 10) }]);
  });
});

it('Pular registra com um toque, sem perguntar o motivo, a qualquer hora', async () => {
  await open('/', both(['08:00']), doses());
  await press('Pular, Remédio A, 08:00');
  expect(saved()).toMatchObject([{ id: 'A_2026-12-28_08:00', status: 'skipped', takenAt: null, note: null }]);
  await publish(doses());
  expect(screen.getByText('Pulada')).toBeOnTheScreen();
});

describe('Desfazer', () => {
  it('logo depois de registrar, a dose volta à situação anterior; só vale para o último registro do horário', async () => {
    const result = await open('/', both(['08:00']), doses());
    await press('Pular, Remédio A, 08:00');
    await publish(doses());
    await press('Pular, Remédio B, 08:00');
    await publish(doses());
    absent('Desfazer, Remédio A, 08:00');
    expect(button('Corrigir, Remédio A, 08:00')).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await press('Desfazer, Remédio B, 08:00');
    expect(jest.mocked(eraseDose).mock.calls).toEqual([['pessoa', 'B_2026-12-28_08:00']]);
    await answerDoses(doses(pending(saved()[0] as DoseInput)));
    expect(screen.getByText('Sem registro')).toBeOnTheScreen();
    expect(button('Tomei, Remédio B, 08:00')).toBeOnTheScreen();
  });

  it('depois de "Tomei todos", vale para cada uma, por 5 minutos', async () => {
    await open('/', both(['10:00']), doses());
    await press('Tomei todos, 10:00');
    await publish(doses());
    expect(button('Desfazer, Remédio A, 10:00')).toBeOnTheScreen();
    expect(button('Desfazer, Remédio B, 10:00')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(5 * 60_000));
    absent('Desfazer, Remédio A, 10:00');
    absent('Desfazer, Remédio B, 10:00');
    expect(button('Corrigir, Remédio A, 10:00')).toBeOnTheScreen();
  });

  it('se valeu o registro de outro aparelho, ou se a dose já foi corrigida, não há o que desfazer', async () => {
    await open('/', both(['08:00']), doses());
    await press('Pular, Remédio A, 08:00');
    await publish(doses());
    expect(button('Desfazer, Remédio A, 08:00')).toBeOnTheScreen();
    const mine = pending(saved()[0] as DoseInput);
    await answerDoses(doses({ ...mine, note: 'com febre' }));
    absent('Desfazer, Remédio A, 08:00');
    await answerDoses(doses({ ...mine, status: 'taken', takenAt: new Date(2026, 11, 28, 8, 0) }));
    absent('Desfazer, Remédio A, 08:00');
    expect(button('Corrigir, Remédio A, 08:00')).toBeOnTheScreen();
  });

  it('registro que já estava lá não se desfaz com um toque, e uma falha é dita', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(eraseDose).mockRejectedValue(new Error('texto interno'));
    await open('/', both(['10:00']), doses(pending({ ...record('2026-12-28', 0, taken(2026, 11, 28, 10, 0)), id: 'A_2026-12-28_10:00', slotTime: '10:00' })));
    absent('Desfazer, Remédio A, 10:00');
    await press('Tomei, Remédio B, 10:00');
    await publish(doses());
    await press('Desfazer, Remédio B, 10:00');
    expect(screen.getByText('Não foi possível desfazer. Tente de novo.')).toBeOnTheScreen();
  });
});

describe('Tomei todos', () => {
  const three = (time: string) =>
    listOf(['A', 'B', 'C'].map((id) => medication(id, `Remédio ${id}`)), ['A', 'B', 'C'].map((id) => version({ medicationId: id, times: [time, '23:50'] })));

  it('registra só as que não têm registro, com uma pergunta só', async () => {
    const skipped = record('2026-12-28', 0, { status: 'skipped', note: null });
    await open('/', three('08:00'), doses(skipped));
    await press('Tomei todos, 08:00');
    expect(screen.getByText('Remédio B, 1 comprimido Remédio C, 1 comprimido')).toBeOnTheScreen();
    await press('No horário (08:00)');
    expect(saved().map(({ id, takenAt }) => [id, takenAt])).toEqual([
      ['B_2026-12-28_08:00', new Date(2026, 11, 28, 8, 0)],
      ['C_2026-12-28_08:00', new Date(2026, 11, 28, 8, 0)],
    ]);
    await publish(doses(skipped));
    absent('Tomei todos, 08:00');
    expect(button('Tomei todos, 23:50')).toBeOnTheScreen();
  });

  it('com uma só dose sem registro, não aparece', async () => {
    await open('/', three('08:00'), doses(record('2026-12-28', 0, taken(2026, 11, 28, 8, 0)), pending({ ...record('2026-12-28', 0, taken(2026, 11, 28, 8, 0)), id: 'B_2026-12-28_08:00', medicationId: 'B' })));
    absent('Tomei todos, 08:00');
    expect(button('Tomei, Remédio C, 08:00')).toBeOnTheScreen();
  });

  it('se uma falha ao salvar, as outras ficam, e o app diz qual foi', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(recordDose).mockImplementation(async (_uid, { medicationId }) => {
      if (medicationId === 'B') throw new Error('texto interno');
    });
    await open('/', three('10:00'), doses());
    await press('Tomei todos, 10:00');
    expect(saved()).toHaveLength(3);
    expect(screen.getByText('Não foi possível salvar o registro de Remédio B. Tente de novo.')).toBeOnTheScreen();
    expect(screen.queryByText(/texto interno/)).toBeNull();
  });

  it('se outro aparelho registrou uma com a pergunta aberta, ela não é gravada de novo', async () => {
    await open('/', three('08:00'), doses());
    await press('Tomei todos, 08:00');
    await answerDoses(doses(record('2026-12-28', 0, taken(2026, 11, 28, 8, 0))));
    await press('Agora (10:00)');
    expect(saved().map(({ medicationId }) => medicationId)).toEqual(['B', 'C']);
  });
});

/** Um módulo novo a cada teste: ele guarda o último toque, e o relógio do teste recomeça. */
const useRealTaps = () =>
  jest.isolateModules(() => {
    const real = jest.requireActual<{ acceptTap: typeof acceptTap }>('@/features/doses/accept-tap');
    jest.mocked(acceptTap).mockImplementation(real.acceptTap);
  });

it('o toque repetido não responde à pergunta que acabou de abrir nem registra duas vezes o "se necessário"', async () => {
  useRealTaps();
  const list = both(['08:00']);
  await open('/', { ...list, medications: [...list.medications, medication('C', 'Remédio C')], schedules: [...list.schedules, { ...version({ medicationId: 'C', kind: 'asNeeded', times: [] }), isPending: false }] }, doses());
  await fireEvent.press(button('Tomei, Remédio A, 08:00'));
  await fireEvent.press(button('No horário (08:00)'));
  expect(saved()).toEqual([]);
  await act(async () => jest.advanceTimersByTime(1000));
  await fireEvent.press(button('No horário (08:00)'));
  await act(async () => jest.advanceTimersByTime(1000));
  await fireEvent.press(button('Registrar, Remédio C'));
  await fireEvent.press(button('Registrar, Remédio C'));
  expect(saved().map(({ medicationId }) => medicationId)).toEqual(['A', 'C']);
});

it('o toque repetido não registra o remédio que subiu para o lugar do primeiro', async () => {
  useRealTaps();
  await open('/', both(['10:00']), doses());
  await fireEvent.press(button('Tomei, Remédio A, 10:00'));
  await publish(doses());
  await fireEvent.press(button('Tomei, Remédio B, 10:00'));
  expect(saved().map(({ medicationId }) => medicationId)).toEqual(['A']);
  await fireEvent.press(button('Desfazer, Remédio A, 10:00'));
  await fireEvent.press(button('Corrigir, Remédio A, 10:00'));
  expect(eraseDose).not.toHaveBeenCalled();
  expect(screen.getByRole('header', { name: 'Hoje' })).toBeOnTheScreen();
  // O `expo-router` liga os temporizadores falsos ao abrir o app.
  await act(async () => jest.advanceTimersByTime(1000));
  await press('Tomei, Remédio B, 10:00');
  expect(saved().map(({ medicationId }) => medicationId)).toEqual(['A', 'B']);
});

it('enquanto os registros não chegam, não há o que tocar; sem internet, há', async () => {
  await open('/', both(['10:00']), null);
  absent('Tomei, Remédio A, 10:00');
  absent('Tomei todos, 10:00');
  await answerDoses({ ...doses(), isConfirmed: false });
  await press('Tomei, Remédio A, 10:00');
  expect(saved()).toHaveLength(1);
});

describe('se necessário', () => {
  const LIST = listOf([medication('C', 'Remédio C')], [version({ medicationId: 'C', kind: 'asNeeded', times: [], doseLabel: '20 gotas' })]);

  it('registra com a hora atual, mostra o último registro e pode ser desfeito', async () => {
    const result = await open('/', LIST, doses());
    expect(screen.queryByText(/Último registro|Sem registro/)).toBeNull();
    absent('Desfazer, Remédio C');
    jest.mocked(newDoseId).mockReturnValueOnce('primeira');
    await press('Registrar, Remédio C');
    expect(saved()).toEqual([
      expect.objectContaining({ id: 'primeira', medicationId: 'C', doseLabel: '20 gotas', day: '2026-12-28', slotTime: null, scheduledFor: null, status: 'taken', takenAt: NOW }),
    ]);
    await publish(doses());
    expect(screen.getByText('Último registro: hoje às 10:00')).toBeOnTheScreen();
    expect(screen.getByText('Pendente de sincronização')).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await press('Desfazer, Remédio C');
    expect(jest.mocked(eraseDose).mock.calls).toEqual([['pessoa', 'primeira']]);
    await answerDoses(doses());
    expect(screen.queryByText(/Último registro/)).toBeNull();
    absent('Desfazer, Remédio C');
  });

  it('vale o mais novo, diz de que dia é, e só desfaz o que foi registrado agora; sem o servidor, diz que é deste aparelho', async () => {
    const at = (id: string, day: string, takenAt: Date) =>
      ({ ...pending({ id, medicationId: 'C', medicationName: 'Remédio C', doseLabel: '20 gotas', day, slotTime: null, scheduledFor: null, status: 'taken', takenAt, timeZone: 'America/Sao_Paulo', note: null }), isPending: false, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    const old = [at('2', '2026-12-27', new Date(2026, 11, 27, 22, 0)), at('1', '2026-12-26', new Date(2026, 11, 26, 9, 0))];
    await open('/', LIST, doses(...old));
    expect(screen.getByText('Último registro: ontem às 22:00')).toBeOnTheScreen();
    absent('Desfazer, Remédio C');
    await answerDoses(doses(...old.slice(1), ...YESTERDAY));
    expect(screen.getByText('Último registro: em 26/12/2026 às 09:00')).toBeOnTheScreen();
    await answerDoses({ ...doses(...old), isConfirmed: false });
    expect(screen.getByText('Último registro neste aparelho: ontem às 22:00')).toBeOnTheScreen();
  });

  it('se não deu para salvar, diz isso', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(recordDose).mockRejectedValue(new Error('texto interno'));
    await open('/', LIST, doses());
    await press('Registrar, Remédio C');
    expect(screen.getByText('Não foi possível salvar o registro. Tente de novo.')).toBeOnTheScreen();
  });
});
