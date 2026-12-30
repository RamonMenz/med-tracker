import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

import { openExactAlarmSettings } from '@/features/reminders/med-reminders';

type Access = typeof import('@/features/reminders/reminder-access.native');
const { allowExactAlarms, allowNotifications, askToNotify, readReminderAccess } = jest.requireActual<Access>('@/features/reminders/reminder-access.native');

const mockNative = { isExact: true };
jest.mock('expo-notifications', () => ({
  AndroidImportance: { NONE: 2, HIGH: 6 },
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  getNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(async () => ({})),
}));
jest.mock('@/features/reminders/med-reminders', () => ({
  SNOOZE_ACTION: 'snooze',
  canScheduleExactAlarms: () => mockNative.isExact,
  openExactAlarmSettings: jest.fn(),
}));

/** `canNotify`: o que o Android mostra de fato. `granted`: a permissão. */
type State = { granted?: boolean; canNotify?: boolean; canAskAgain?: boolean; importance?: number | null };
function setUp({ granted = true, canNotify = granted, canAskAgain = true, importance = 6 }: State) {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(
    { granted, canAskAgain, status: canNotify ? 'granted' : 'denied' } as Notifications.NotificationPermissionsStatus,
  );
  jest.mocked(Notifications.getNotificationChannelAsync).mockResolvedValue(
    importance === null ? null : ({ importance } as Notifications.NotificationChannel),
  );
}
const sendIntent = jest.spyOn(Linking, 'sendIntent');
const openSettings = jest.spyOn(Linking, 'openSettings');

beforeEach(() => {
  jest.clearAllMocks();
  mockNative.isExact = true;
  sendIntent.mockResolvedValue(undefined);
  openSettings.mockResolvedValue(undefined);
});

test.each([
  ['tudo permitido', {}, false],
  ['antes de existir o canal', { importance: null }, false],
  ['sem a permissão', { granted: false }, true],
  ['com as notificações do app desligadas', { canNotify: false }, true],
  ['com só os lembretes desligados', { importance: 2 }, true],
])('%s', async (_name, state, isBlocked) => {
  setUp(state);
  expect(await readReminderAccess()).toEqual({ isBlocked, canBeLate: false });
});

test('sem a permissão de alarmes, os avisos podem atrasar', async () => {
  setUp({});
  mockNative.isExact = false;
  expect(await readReminderAccess()).toEqual({ isBlocked: false, canBeLate: true });
});

test('o canal existe antes de o Android perguntar; com a permissão dada ou sem poder perguntar, não pergunta', async () => {
  setUp({ granted: false });
  jest.mocked(Notifications.requestPermissionsAsync).mockImplementationOnce(async () => {
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalled();
    return {} as Notifications.NotificationPermissionsStatus;
  });
  expect(await askToNotify()).toBe(true);
  setUp({});
  expect(await askToNotify()).toBe(false);
  setUp({ granted: false, canAskAgain: false });
  expect(await askToNotify()).toBe(false);
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});

test('permitir: pergunta se puder; senão, abre a tela do app ou a dos lembretes', async () => {
  setUp({ granted: false });
  await allowNotifications();
  expect(sendIntent).not.toHaveBeenCalled();
  setUp({ granted: false, canAskAgain: false });
  await allowNotifications();
  expect(sendIntent.mock.calls.at(-1)?.[0]).toBe('android.settings.APP_NOTIFICATION_SETTINGS');
  setUp({ importance: 2 });
  await allowNotifications();
  expect(sendIntent.mock.calls.at(-1)?.[0]).toBe('android.settings.CHANNEL_NOTIFICATION_SETTINGS');
  expect(openSettings).not.toHaveBeenCalled();
});

test('se o celular não tiver a tela, abre a do app; se nem ela, falha', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.mocked(openExactAlarmSettings).mockImplementation(() => { throw new Error('sem tela'); });
  await allowExactAlarms();
  expect(openSettings).toHaveBeenCalledTimes(1);
  openSettings.mockRejectedValue(new Error('nenhuma'));
  await expect(allowExactAlarms()).rejects.toThrow('nenhuma');
});
