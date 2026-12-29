import { act, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { acceptTap } from '@/features/doses/accept-tap';
import { correctDose, type DosesList, eraseDose, listenToOlderDoses } from '@/features/doses/doses.repo';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { answerDoses, answerOlder, button, doses, LIST, listOf, medication, open, record, startDay, taken, YESTERDAY } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
// Os testes tocam mais depressa do que uma pessoa. O toque repetido é conferido em record-doses.test.tsx.
jest.mock('@/features/doses/accept-tap', () => ({ acceptTap: jest.fn() }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: jest.fn(() => null) }));

const press = (name: string) => userEvent.press(button(name));
const choose = (name: string) => userEvent.press(screen.getByRole('radio', { name }));
const isChecked = (name: string) => screen.getByRole('radio', { name }).props.accessibilityState.checked;
const corrected = () => jest.mocked(correctDose).mock.calls.map(([, dose]) => dose);
const atHome = () => expect(screen.getByRole('header', { name: 'Hoje' })).toBeOnTheScreen();
const TAKEN = record('2026-12-28', 0, taken(2026, 11, 28, 8, 10));

async function pick(field: RegExp, date: Date) {
  await userEvent.press(screen.getByRole('button', { name: field }));
  const { default: picker } = jest.requireMock<{ default: jest.Mock }>('@react-native-community/datetimepicker');
  await act(async () => picker.mock.calls.at(-1)?.[0].onValueChange(null, date));
}

beforeEach(async () => {
  await startDay();
  jest.mocked(acceptTap).mockReturnValue(true);
  jest.mocked(correctDose).mockReset().mockResolvedValue(undefined);
  jest.mocked(eraseDose).mockReset().mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

it('corrige a hora e a observação, e volta', async () => {
  const result = await open('/', LIST, doses(...YESTERDAY, TAKEN));
  await press('Corrigir, Remédio A, 08:00');
  expect(screen.getByText('Horário previsto: segunda, 28/12/2026, às 08:00')).toBeOnTheScreen();
  expect([isChecked('Tomada'), isChecked('Pulada')]).toEqual([true, false]);
  expect(button('Dia em que tomou, 28/12/2026')).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);
  await pick(/^Hora em que tomou, 08:10$/, new Date(2026, 0, 15, 10, 30));
  await press('Salvar');
  expect(screen.getByText('Essa hora ainda não chegou.')).toBeOnTheScreen();
  expect(corrected()).toEqual([]);
  await pick(/^Hora em que tomou, 10:30$/, new Date(2026, 0, 15, 8, 40));
  await userEvent.type(screen.getByLabelText('Observação (opcional)'), 'depois do café');
  await press('Salvar');
  expect(corrected()).toMatchObject([{ id: TAKEN.id, status: 'taken', takenAt: new Date(2026, 11, 28, 8, 40), note: 'depois do café' }]);
  atHome();
  await answerDoses(doses(...YESTERDAY, { ...TAKEN, note: 'depois do café' }));
  expect(screen.getByText('Observação: depois do café')).toBeOnTheScreen();
});

it('uma dose pulada ontem vira tomada, com dia e hora informados', async () => {
  await open('/history/2026-12-27', LIST, doses(...YESTERDAY));
  await press('Corrigir, Remédio A, 23:50');
  expect(screen.queryByText('Hora em que tomou')).toBeNull();
  await choose('Tomada');
  await press('Salvar');
  expect(screen.getByText('Escolha o dia.')).toBeOnTheScreen();
  expect(screen.getByText('Informe a hora.')).toBeOnTheScreen();
  await pick(/^Dia em que tomou, Escolher dia$/, new Date(2026, 11, 28, 12));
  await pick(/^Hora em que tomou, Escolher horário$/, new Date(2026, 0, 15, 0, 10));
  await press('Salvar');
  expect(corrected()).toMatchObject([{ day: '2026-12-27', status: 'taken', takenAt: new Date(2026, 11, 28, 0, 10) }]);
  expect(screen.getByRole('header', { name: 'Doses do dia' })).toBeOnTheScreen();
});

it('sem mudar nada, Salvar só volta; Cancelar não grava', async () => {
  await open('/', LIST, doses(TAKEN));
  await press('Corrigir, Remédio A, 08:00');
  await press('Salvar');
  atHome();
  await press('Corrigir, Remédio A, 08:00');
  await choose('Pulada');
  await press('Cancelar');
  atHome();
  expect(corrected()).toEqual([]);
});

it('apagar pede confirmação e volta', async () => {
  await open('/', LIST, doses(TAKEN));
  await press('Corrigir, Remédio A, 08:00');
  await press('Apagar registro');
  expect(screen.getByText('O registro de Remédio A será apagado, e a dose de segunda, 28/12/2026, às 08:00, volta a ficar sem registro.')).toBeOnTheScreen();
  await userEvent.press(screen.getAllByRole('button', { name: 'Cancelar' }).at(-1) as never);
  expect(eraseDose).not.toHaveBeenCalled();
  await press('Apagar registro');
  await userEvent.press(screen.getAllByRole('button', { name: 'Apagar registro' }).at(-1) as never);
  expect(jest.mocked(eraseDose).mock.calls).toEqual([['pessoa', TAKEN.id]]);
  atHome();
});

it('se não deu para salvar ou apagar, diz isso e continua na tela', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(correctDose).mockRejectedValue(new Error('texto interno'));
  jest.mocked(eraseDose).mockRejectedValue(new Error('texto interno'));
  await open(`/dose/${encodeURIComponent(TAKEN.id)}`, LIST, doses(TAKEN));
  await choose('Pulada');
  await press('Salvar');
  expect(screen.getByText('Não foi possível salvar. Tente de novo.')).toBeOnTheScreen();
  await press('Apagar registro');
  await userEvent.press(screen.getAllByRole('button', { name: 'Apagar registro' }).at(-1) as never);
  expect(screen.getByText('Não foi possível apagar o registro. Tente de novo.')).toBeOnTheScreen();
  expect(screen.queryByText(/texto interno/)).toBeNull();
});

it('"se necessário": corrige o último registro, sem a escolha de pulada', async () => {
  const list = listOf([medication('C', 'Remédio C')], [version({ medicationId: 'C', kind: 'asNeeded', times: [] })]);
  const last: DosesList['items'][number] = { ...TAKEN, id: 'x', medicationId: 'C', medicationName: 'Remédio C', slotTime: null, scheduledFor: null };
  await open('/', list, doses(last));
  await press('Corrigir o último registro, Remédio C');
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText('Se necessário, sem horário previsto')).toBeOnTheScreen();
  await pick(/^Dia em que tomou/, new Date(2026, 11, 27, 12));
  await press('Salvar');
  expect(corrected()).toMatchObject([{ id: 'x', day: '2026-12-27', takenAt: new Date(2026, 11, 27, 8, 10) }]);
});

it('registro que não está aqui: diz isso, sem afirmar antes de o servidor responder', async () => {
  await open('/dose/nada', LIST, null);
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  await answerDoses({ ...doses(), isConfirmed: false });
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  await answerDoses(doses());
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  await answerOlder({ id: 'nada' }, { ...doses(), isConfirmed: false });
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  await answerOlder({ id: 'nada' }, doses());
  expect(screen.getByText(/^Este registro não está disponível aqui\./)).toBeOnTheScreen();
  await press('Voltar');
  atHome();
});

it('registro antigo: procura só ele, corrige, e apagado não diz que foi em outro aparelho', async () => {
  const old = record('2026-12-05', 0, taken(2026, 11, 5, 8, 0));
  await open(`/dose/${encodeURIComponent(old.id)}`, LIST, doses());
  await answerOlder({ id: old.id }, doses(old));
  expect(screen.getByText('Horário previsto: sábado, 05/12/2026, às 08:00')).toBeOnTheScreen();
  jest.mocked(eraseDose).mockImplementation(async () => answerOlder({ id: old.id }, doses()));
  await press('Apagar registro');
  await userEvent.press(screen.getAllByRole('button', { name: 'Apagar registro' }).at(-1) as never);
  expect(jest.mocked(eraseDose).mock.calls).toEqual([['pessoa', old.id]]);
  expect(screen.queryByText(/outro aparelho/)).toBeNull();
  atHome();
});

it('identificador que apontaria para outro lugar do banco não vira consulta', async () => {
  await open(`/dose/${encodeURIComponent('a/b/c')}`, LIST, doses());
  expect(screen.getByText(/^Este registro não está disponível aqui\./)).toBeOnTheScreen();
  expect(listenToOlderDoses).not.toHaveBeenCalled();
});
