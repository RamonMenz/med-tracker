import AsyncStorage from '@react-native-async-storage/async-storage';

import { clearDeviceReminders, syncDeviceReminders } from '@/features/reminders/device-reminders';
import { REMINDER_PREFERENCES_KEY, writeReminderPreferences } from '@/features/reminders/reminder-preferences.storage';

import { announceUser } from '../../test-utils/session';
import { answer, answerDoses, doses, LIST, listOf, moveClock, open, record, startDay, taken } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

const sync = jest.mocked(syncDeviceReminders);
const last = () => sync.mock.calls.at(-1)?.[0];
const ids = () => last()?.reminders.map(({ id }) => id);

beforeEach(async () => {
  await startDay();
  await writeReminderPreferences({ isOn: true, showsMedications: true });
});
afterEach(() => jest.useRealTimers());

test('só mexe nos avisos quando os remédios e os registros carregaram, e de fonte confiável', async () => {
  await open('/', null, null);
  await answer({ ...listOf([], []), isConfirmed: false, isPartial: true });
  await answerDoses(doses());
  expect(sync).not.toHaveBeenCalled();
  await answer(LIST);
  // A das 08:00 já passou: o próximo aviso dela é amanhã.
  expect(ids()).toEqual(['daily-23:50', 'daily-08:00']);
  expect(last()?.uid).toBe('pessoa');

  // A internet caiu: sem a cópia nem a resposta, a lista vazia não diz nada.
  const count = sync.mock.calls.length;
  await answer({ ...listOf([], []), isConfirmed: false, isPartial: true });
  expect(sync).toHaveBeenCalledTimes(count);
  // Com os remédios, mas sem saber quais doses já foram registradas, também não.
  await answerDoses({ ...doses(), isConfirmed: false, isPartial: true });
  await answer(LIST);
  expect(sync).toHaveBeenCalledTimes(count);
  await answerDoses(doses());
  await answer(listOf([], []));
  expect(ids()).toEqual([]);
  expect(clearDeviceReminders).not.toHaveBeenCalled();
});

test('os registros ainda não carregados não fazem avisar do que já foi registrado', async () => {
  await open('/', LIST, null);
  expect(sync).not.toHaveBeenCalled();
  await answerDoses(doses(record('2026-12-28', 1, taken(2026, 11, 28, 9, 0))));
  expect(ids()).toContain('date-2026-12-29-23:50');
  expect(last()?.doneSlots).toEqual([{ day: '2026-12-28', slotTime: '23:50' }]);
});

test('refaz ao voltar ao app', async () => {
  await open('/', LIST, doses());
  const count = sync.mock.calls.length;
  await moveClock(2026, 11, 28, 10, 0);
  expect(sync).toHaveBeenCalledTimes(count + 1);
});

test('desligados, tira tudo o que estava agendado; sem conseguir ler a escolha, não mexe', async () => {
  await writeReminderPreferences({ isOn: false, showsMedications: true });
  await open('/', LIST, doses());
  expect(clearDeviceReminders).toHaveBeenCalledTimes(1);
  expect(sync).not.toHaveBeenCalled();

  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await AsyncStorage.setItem(REMINDER_PREFERENCES_KEY, 'ilegível');
  await open('/', LIST, doses());
  expect(clearDeviceReminders).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});

test('a falha ao agendar vai para o log sem dados da pessoa, e a tela continua', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  sync.mockRejectedValue(new Error('Remédio A'));
  await open('/', LIST, doses());
  expect(log.mock.calls.every(([text]) => text === '[reminders.sync] Error')).toBe(true);
  expect(log).toHaveBeenCalled();
  sync.mockResolvedValue(undefined);
  await announceUser(null);
});
