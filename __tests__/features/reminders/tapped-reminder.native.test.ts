import { renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';

const { useTappedReminder, forgetTappedReminder } = jest.requireActual<typeof import('@/features/reminders/device-reminders.native')>(
  '@/features/reminders/device-reminders.native',
);

jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  setNotificationHandler: jest.fn(),
  useLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
}));
jest.mock('@/features/reminders/med-reminders', () => ({}));

const DEFAULT = Notifications.DEFAULT_ACTION_IDENTIFIER;
async function tapped(data: unknown, { action = DEFAULT, date = new Date(2026, 11, 28, 8, 0) } = {}) {
  const response = { actionIdentifier: action, notification: { date: date.getTime(), request: { identifier: 'x', content: { data }, trigger: null } } };
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(response as unknown as Notifications.NotificationResponse);
  return (await renderHook(() => useTappedReminder())).result.current;
}

test('o aviso com data diz o dia; o repetido vale para a última vez que o relógio marcou o horário', async () => {
  expect(await tapped({ uid: 'pessoa', slotTime: '08:00', day: '2026-12-20' })).toEqual({ uid: 'pessoa', slotTime: '08:00', day: '2026-12-20' });
  expect(await tapped({ uid: 'pessoa', slotTime: '08:00' })).toEqual({ uid: 'pessoa', slotTime: '08:00', day: '2026-12-28' });
  // Vale a hora da entrega, e não a do toque: o das 23:50 pode chegar às 00:02.
  expect(await tapped({ uid: 'pessoa', slotTime: '23:50' }, { date: new Date(2026, 11, 29, 0, 2) })).toEqual({ uid: 'pessoa', slotTime: '23:50', day: '2026-12-28' });
});

test('nenhum toque, outro botão ou um aviso que não é lembrete não abrem nada', async () => {
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(null);
  expect((await renderHook(() => useTappedReminder())).result.current).toBeNull();
  expect(await tapped({ uid: 'pessoa', slotTime: '08:00' }, { action: 'snooze' })).toBeNull();
  expect(await tapped({ outro: 'aviso' })).toBeNull();
  forgetTappedReminder();
  expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
});
