import { userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { listenToOlderDoses } from '@/features/doses/doses.repo';
import type { MedicationsList } from '@/features/medications/medications.repo';
import { clearSavedCsv, saveCsv } from '@/lib/file';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { announceUser } from '../../test-utils/session';
import { answer, answerDoses, answerOlder, button, doses, listOf, medication, open, record, startDay, taken } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/lib/with-timeout', () => ({ ...jest.requireActual('@/lib/with-timeout'), SERVER_TIMEOUT_MS: 300 }));

const HEADER = 'data;horario_previsto;remedio;quantidade;situacao;hora_registrada;observacao;enviada_em';
const NEWEST = { from: '2026-11-29', to: null };
const BEFORE_ALL = { from: null, to: '2026-11-28' };
const LIST: MedicationsList = listOf([medication('A', '=Remédio A'), medication('C', 'Remédio C')], [
  version({ medicationId: 'A', times: ['08:00', '23:50'], doseLabel: '1/2', effectiveFrom: '2026-12-27T00:00' }),
  version({ medicationId: 'C', kind: 'asNeeded', times: [], effectiveFrom: '2026-12-27T00:00' }),
]);
const named = { medicationName: '=Remédio A', doseLabel: '1/2' };
const TAKEN = { ...record('2026-12-27', 0, { ...taken(2026, 11, 27, 8, 40), note: 'com ; água' }), ...named, createdAt: new Date(2026, 11, 27, 8, 41) };
/** A das 23:50, tomada depois da meia-noite. */
const LATE = { ...record('2026-12-27', 1, taken(2026, 11, 28, 0, 10)), ...named, isPending: true };
const EXTRA = { ...record('2026-12-27', 0, taken(2026, 11, 27, 15, 5)), id: 'x', medicationId: 'C', medicationName: 'Remédio C', slotTime: null, scheduledFor: null, createdAt: new Date(2026, 11, 27, 15, 5) };

const option = (name: string) => screen.getByRole('radio', { name });
const absent = (text: string | RegExp) => expect(screen.queryByText(text)).toBeNull();
const saved = () => jest.mocked(saveCsv).mock.calls;
const lines = () => (saved().at(-1)?.[1] ?? '').split('\r\n');
const silent = <List extends { isConfirmed: boolean }>(list: List) => ({ ...list, isConfirmed: false });

async function openDialog(list: MedicationsList | null = LIST, records = doses()) {
  const result = await open('/settings', list, records);
  await userEvent.press(button('Exportar o histórico'));
  return result;
}

beforeEach(async () => {
  await startDay();
  jest.mocked(listenToOlderDoses).mockReset().mockReturnValue(() => undefined);
  jest.mocked(saveCsv).mockReset().mockResolvedValue(undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

it('tudo: uma linha por dose até agora, da mais antiga para a mais nova', async () => {
  const result = await openDialog();
  expect(option('Tudo')).toBeChecked();
  expect(auditAccessibility(result)).toEqual([]);
  await userEvent.press(button('Exportar'));
  await answerOlder(NEWEST, doses(LATE, EXTRA, TAKEN));
  expect(saveCsv).not.toHaveBeenCalled();
  await answerOlder(BEFORE_ALL, doses());
  expect(saved().map(([name]) => name)).toEqual(['doses-2026-12-28.csv']);
  // A das 23:50 de hoje ainda não chegou.
  expect(lines()).toEqual([
    '\uFEFFsep=;',
    HEADER,
    '27/12/2026;08:00;\'=Remédio A;\'1/2;Tomada;27/12/2026 08:40;"com ; água";27/12/2026 08:41',
    "27/12/2026;23:50;'=Remédio A;'1/2;Tomada;28/12/2026 00:10;;pendente",
    '27/12/2026;se necessário;Remédio C;1 comprimido;Tomada;27/12/2026 15:05;;27/12/2026 15:05',
    "28/12/2026;08:00;'=Remédio A;'1/2;Sem registro;;;",
    '',
  ]);
  expect(screen.queryByRole('radio', { name: 'Tudo' })).toBeNull();
});

it('os dias escolhidos: diz o que falta antes de ler, e os dois dias vêm inteiros', async () => {
  const result = await openDialog();
  absent('Primeiro dia');
  await userEvent.press(option('Escolher os dias'));
  await userEvent.press(button('Exportar'));
  expect(screen.getByText('Escolha o primeiro dia.')).toBeOnTheScreen();
  expect(screen.getByText('Escolha o último dia.')).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);
  expect(listenToOlderDoses).not.toHaveBeenCalled();
  // Voltar para um período pronto tira os dias do caminho.
  await userEvent.press(option('Últimos 7 dias'));
  absent('Escolha o primeiro dia.');
  await userEvent.press(button('Exportar'));
  await answerOlder({ from: '2026-12-22', to: null }, doses({ ...TAKEN, status: 'skipped', takenAt: null, note: null }));
  expect(saved().map(([name]) => name)).toEqual(['doses-2026-12-22_a_2026-12-28.csv']);
  expect(lines()[2]).toBe("27/12/2026;08:00;'=Remédio A;'1/2;Pulada;;;27/12/2026 08:41");
});

it('servidor calado: avisa antes, e só gera o arquivo se a pessoa quiser, com o que o aparelho tem', async () => {
  const result = await openDialog(silent(LIST), silent(doses(TAKEN)));
  await userEvent.press(button('Exportar'));
  await answerOlder(NEWEST, silent(doses()));
  expect(await screen.findByText('O servidor não respondeu. O arquivo terá só o que está neste aparelho e pode ficar incompleto.')).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);
  expect(saveCsv).not.toHaveBeenCalled();
  await userEvent.press(button('Cancelar'));
  expect(saveCsv).not.toHaveBeenCalled();

  await userEvent.press(button('Exportar o histórico'));
  absent(/incompleto/);
  await userEvent.press(button('Exportar'));
  await userEvent.press(await screen.findByRole('button', { name: 'Exportar mesmo assim' }));
  expect(saved()).toHaveLength(1);
  expect(lines().slice(2, -1).map((line) => line.split(';')[4])).toEqual(['Tomada', 'Sem registro neste aparelho', 'Sem registro neste aparelho']);
});

it.each([
  ['registro ilegível', { ...doses(), unreadableCount: 1 }, 'Parte dos seus dados não pôde ser lida. O arquivo pode ficar incompleto.'],
  ['leitura recusada', new Error('texto interno'), 'Não foi possível ler todos os registros. O arquivo pode ficar incompleto.'],
])('%s: também avisa antes, e não diz "Sem registro"', async (_, received, warning) => {
  await openDialog();
  await userEvent.press(button('Exportar'));
  await answerOlder(BEFORE_ALL, doses());
  await answerOlder(NEWEST, received);
  expect(screen.getByText(warning)).toBeOnTheScreen();
  expect(saveCsv).not.toHaveBeenCalled();
  await userEvent.press(button('Exportar mesmo assim'));
  expect(lines().slice(2, -1).map((line) => line.split(';')[4])).toEqual(Array(3).fill('Situação desconhecida'));
});

it('remédio ilegível: também avisa', async () => {
  await openDialog({ ...LIST, unreadableCount: 1 });
  await userEvent.press(option('Últimos 30 dias'));
  await userEvent.press(button('Exportar'));
  await answerOlder(NEWEST, doses());
  expect(screen.getByText(/^Parte dos seus dados não pôde ser lida/)).toBeOnTheScreen();
});

it('período sem dose: não gera arquivo, e só afirma isso com a resposta do servidor', async () => {
  const empty = listOf([], []);
  await openDialog(empty);
  await userEvent.press(option('Últimos 30 dias'));
  await userEvent.press(button('Exportar'));
  await answerOlder(NEWEST, doses());
  expect(screen.getByText('Não há doses neste período.')).toBeOnTheScreen();
  await answer(silent(empty));
  await userEvent.press(button('Exportar'));
  absent('Não há doses neste período.');
  await answerOlder(NEWEST, doses());
  expect(screen.getByText(/^O servidor não respondeu, e este aparelho não tem doses deste período\./)).toBeOnTheScreen();
  expect(saveCsv).not.toHaveBeenCalled();
});

it('vale o que chegou durante a leitura, e não o que havia no começo dela', async () => {
  await openDialog(silent(listOf([], [])), silent(doses()));
  await userEvent.press(option('Últimos 30 dias'));
  await userEvent.press(button('Exportar'));
  await answer(LIST);
  await answerDoses(doses());
  await answerOlder(NEWEST, doses(TAKEN));
  expect(lines().slice(2, -1)).toHaveLength(3);
});

it('desistir durante a leitura não gera arquivo', async () => {
  const stop = jest.fn();
  jest.mocked(listenToOlderDoses).mockReturnValue(stop);
  await openDialog();
  await userEvent.press(button('Exportar'));
  await userEvent.press(button('Cancelar'));
  expect(stop).toHaveBeenCalledTimes(2);
  await answerOlder(NEWEST, doses(TAKEN));
  await answerOlder(BEFORE_ALL, doses());
  expect(saveCsv).not.toHaveBeenCalled();
});

it('se o arquivo falhar, diz isso sem mostrar o erro, e dá para tentar de novo', async () => {
  jest.mocked(saveCsv).mockRejectedValueOnce(new Error('caminho-do-arquivo'));
  await openDialog();
  await userEvent.press(option('Últimos 30 dias'));
  await userEvent.press(button('Exportar'));
  await answerOlder(NEWEST, doses(TAKEN));
  expect(screen.getByText('Não foi possível gerar o arquivo. Tente de novo.')).toBeOnTheScreen();
  absent(/caminho/);
  await userEvent.press(button('Exportar'));
  await answerOlder(NEWEST, doses(TAKEN));
  expect(saved()).toHaveLength(2);
  expect(screen.queryByRole('radio', { name: 'Tudo' })).toBeNull();
});

it('trocar de conta no meio da leitura não gera arquivo; as cópias que sobraram saem ao abrir o app', async () => {
  await openDialog();
  expect(clearSavedCsv).toHaveBeenCalledTimes(1);
  await userEvent.press(button('Exportar'));
  await announceUser('outra');
  await answerOlder(NEWEST, doses(TAKEN));
  await answerOlder(BEFORE_ALL, doses());
  expect(saveCsv).not.toHaveBeenCalled();
});
