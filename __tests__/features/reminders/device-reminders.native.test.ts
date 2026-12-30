import type { ReminderSync } from '@/features/reminders/reminder-sync';

type Request = { identifier: string; content: { title: string; body: string | null; data: Record<string, unknown> }; trigger: Record<string, unknown> };
type Device = typeof import('@/features/reminders/device-reminders.native');

/** O que a biblioteca guarda e o que está na barra. */
const mockScheduled = new Map<string, Request>();
const mockTray = new Map<string, { date: number; request: Request }>();
const mockCalls: string[] = [];
const mockNative = { isExact: true };

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 6 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', WEEKLY: 'weekly' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  getAllScheduledNotificationsAsync: async () => [...mockScheduled.values()],
  getPresentedNotificationsAsync: async () => [...mockTray.values()],
  scheduleNotificationAsync: jest.fn(async (request: Request) => {
    mockCalls.push(`agenda ${request.identifier}`);
    // O Android devolve o instante em `value`.
    const { date, ...trigger } = request.trigger;
    mockScheduled.set(request.identifier, { ...request, trigger: date instanceof Date ? { ...trigger, value: date.getTime() } : trigger });
  }),
  cancelScheduledNotificationAsync: async (id: string) => { mockCalls.push(`cancela ${id}`); mockScheduled.delete(id); },
  dismissNotificationAsync: async (id: string) => { mockTray.delete(id); },
  cancelAllScheduledNotificationsAsync: async () => mockScheduled.clear(),
  dismissAllNotificationsAsync: async () => mockTray.clear(),
}));
jest.mock('@/features/reminders/med-reminders', () => ({
  SNOOZE_ACTION: 'snooze',
  SNOOZED_PREFIX: 'snoozed-',
  canScheduleExactAlarms: () => mockNative.isExact,
  setDoneSlots: jest.fn(async () => undefined),
  rebuildAlarms: jest.fn(async () => { mockCalls.push('refaz os alarmes'); }),
}));

const MINUTE = 60_000;
const NOW = new Date('2026-12-28T10:40:00Z'); // 07:40 em São Paulo.
const inMinutes = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE);
const content = (body: string | null) => ({ title: 'Hora do remédio', body });

const daily = (slotTime: string, body = 'A'): ReminderSync['reminders'][number] => ({
  id: `daily-${slotTime}`, content: content(body), data: { uid: 'pessoa', slotTime }, trigger: { type: 'daily' },
});
const dated = (minutes: number, body = 'A', day = '2026-12-28'): ReminderSync['reminders'][number] => ({
  id: `date-${day}-${minutes}`, content: content(body), data: { uid: 'pessoa', slotTime: '08:00', day }, trigger: { type: 'date', day, at: inMinutes(minutes) },
});
const plan = (reminders: ReminderSync['reminders'], change: Partial<ReminderSync> = {}): ReminderSync => ({
  uid: 'pessoa', timeZone: 'America/Sao_Paulo', reminders, doneSlots: [], missingAt: () => content('A'), ...change,
});
/** Um aviso que a pessoa adiou. */
function snoozed(slotTime: string, minutes: number, uid = 'pessoa') {
  const identifier = `snoozed-2026-12-28-${slotTime}`;
  mockScheduled.set(identifier, {
    identifier, content: { ...content('A e B'), data: { uid, slotTime, day: '2026-12-28' } }, trigger: { type: 'date', value: inMinutes(minutes).getTime() },
  });
}
function presented(identifier: string, data: Record<string, unknown>, date = NOW) {
  mockTray.set(identifier, { date: date.getTime(), request: { identifier, content: { ...content('A'), data }, trigger: {} } });
}
const callsOf = async (action: Promise<void>) => {
  mockCalls.length = 0;
  await action;
  return [...mockCalls];
};
const scheduledIds = () => [...mockScheduled.keys()].sort();

let device: Device;
beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.resetModules();
  mockScheduled.clear();
  mockTray.clear();
  mockCalls.length = 0;
  mockNative.isExact = true;
  // Como ao abrir o app: a fila e o que o módulo sabe começam do zero.
  device = jest.requireActual<Device>('@/features/reminders/device-reminders.native');
});
afterEach(() => jest.useRealTimers());

test('troca só o que mudou, e cancela antes de agendar', async () => {
  await device.syncDeviceReminders(plan([daily('08:00'), daily('20:00'), dated(30), dated(60)]));
  expect(scheduledIds()).toHaveLength(4);
  expect(await callsOf(device.syncDeviceReminders(plan([daily('08:00'), daily('20:00'), dated(30), dated(60)])))).toEqual([]);

  const moved = { ...dated(60), trigger: { type: 'date' as const, day: '2026-12-28', at: inMinutes(120) } };
  expect(await callsOf(device.syncDeviceReminders(plan([daily('08:00', 'B'), moved, daily('22:00')])))).toEqual([
    'cancela daily-20:00', 'cancela date-2026-12-28-30', 'agenda daily-08:00', 'agenda date-2026-12-28-60', 'agenda daily-22:00',
  ]);
});

test('ao abrir e ao mudar a permissão de alarmes, entrega tudo de novo ao Android, que pode tê-los apagado', async () => {
  const reminders = [daily('08:00')];
  expect(await callsOf(device.syncDeviceReminders(plan(reminders)))).toEqual(['refaz os alarmes', 'agenda daily-08:00']);
  expect(await callsOf(device.syncDeviceReminders(plan(reminders)))).toEqual([]);
  mockNative.isExact = false;
  expect(await callsOf(device.syncDeviceReminders(plan(reminders)))).toEqual(['refaz os alarmes']);
});

test('o aviso que já venceu e está para tocar não é cancelado', async () => {
  await device.syncDeviceReminders(plan([dated(1), dated(30)]));
  jest.setSystemTime(inMinutes(1));
  await device.syncDeviceReminders(plan([]));
  expect(scheduledIds()).toEqual(['date-2026-12-28-1']);
});

test('o adiado continua, com o que falta registrar, na mesma hora; sem nada a registrar, sai', async () => {
  snoozed('07:30', 5);
  snoozed('07:00', 6);
  await device.syncDeviceReminders(plan([], { missingAt: ({ slotTime }) => (slotTime === '07:30' ? content('B') : null) }));
  expect([...mockScheduled.values()]).toEqual([
    expect.objectContaining({
      identifier: 'snoozed-2026-12-28-07:30',
      content: expect.objectContaining({ body: 'B', data: { uid: 'pessoa', slotTime: '07:30', day: '2026-12-28' } }),
      trigger: expect.objectContaining({ value: inMinutes(5).getTime() }),
    }),
  ]);
});

test('tira da barra o que não tem mais dose a registrar, pelo dia da dose, e o que é de outra conta', async () => {
  presented('daily-07:30', { uid: 'pessoa', slotTime: '07:30' });
  // Das 23:50 de ontem, entregue hoje.
  presented('daily-23:50', { uid: 'pessoa', slotTime: '23:50' });
  presented('daily-07:00', { uid: 'outra', slotTime: '07:00' });
  presented('de-outra-coisa', {});
  const missingAt = ({ day, slotTime }: { day: string; slotTime: string }) => (`${day} ${slotTime}` === '2026-12-27 23:50' ? null : content('A'));
  await device.syncDeviceReminders(plan([], { missingAt }));
  expect([...mockTray.keys()]).toEqual(['daily-07:30', 'de-outra-coisa']);
});

test('nada de outra conta continua agendado', async () => {
  await device.syncDeviceReminders(plan([daily('08:00'), daily('20:00')]));
  snoozed('07:30', 5);
  await device.syncDeviceReminders({ ...plan([{ ...daily('09:00'), data: { uid: 'outra', slotTime: '09:00' } }]), uid: 'outra' });
  expect(scheduledIds()).toEqual(['daily-09:00']);
});

test('um pedido novo interrompe o anterior, e limpar vale mesmo com um em andamento', async () => {
  const many = Array.from({ length: 100 }, (_, index) => dated(index + 1));
  const first = device.syncDeviceReminders(plan(many));
  while (mockScheduled.size < 5) await Promise.resolve();
  const second = device.syncDeviceReminders(plan([daily('08:00')]));
  await Promise.all([first, second]);
  expect(mockCalls.filter((call) => call.startsWith('agenda')).length).toBeLessThan(10);
  expect(scheduledIds()).toEqual(['daily-08:00']);

  const third = device.syncDeviceReminders(plan(many));
  while (mockScheduled.size < 5) await Promise.resolve();
  presented('daily-08:00', { uid: 'pessoa', slotTime: '08:00' });
  await Promise.all([third, device.clearDeviceReminders()]);
  expect([scheduledIds(), mockTray.size]).toEqual([[], 0]);
});

test('um aviso recusado não impede os outros, quem pediu fica sabendo, e o próximo pedido tenta de novo', async () => {
  const { scheduleNotificationAsync } = jest.requireMock<{ scheduleNotificationAsync: jest.Mock }>('expo-notifications');
  scheduleNotificationAsync.mockRejectedValueOnce(new Error('recusado'));
  const reminders = [daily('08:00'), daily('20:00')];
  await expect(device.syncDeviceReminders(plan(reminders))).rejects.toThrow('recusado');
  expect(scheduledIds()).toEqual(['daily-20:00']);
  await device.syncDeviceReminders(plan(reminders));
  expect(scheduledIds()).toEqual(['daily-08:00', 'daily-20:00']);
});
