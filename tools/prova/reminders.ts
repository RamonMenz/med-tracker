import { requireNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';

export const native = requireNativeModule<{
  canScheduleExactAlarms: () => boolean;
  openExactAlarmSettings: () => void;
  setTaken: (keys: string[]) => void;
  log: (event: string) => void;
  readJournal: () => string;
  clearJournal: () => void;
  device: () => string;
}>('MedReminders');

const CHANNEL = 'reminders';
const MINUTE = 60_000;
export const SNOOZE_MINUTES = 3;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const two = (value: number) => String(value).padStart(2, '0');
const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const timeOf = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;
/** Minuto cheio, `minutes` depois do atual. */
const inMinutes = (minutes: number) => new Date(Math.floor(Date.now() / MINUTE) * MINUTE + minutes * MINUTE);

export async function prepare(): Promise<boolean> {
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Prova', importance: Notifications.AndroidImportance.HIGH });
  await Notifications.setNotificationCategoryAsync('reminder', [
    { identifier: 'snooze', buttonTitle: `Lembrar em ${SNOOZE_MINUTES} min`, options: { opensAppToForeground: false } },
  ]);
  return (await Notifications.requestPermissionsAsync()).granted;
}

const content = (title: string, day: string, slot: string) => ({
  title,
  body: `Previsto para ${slot}`,
  categoryIdentifier: 'reminder',
  data: { day, slot, snoozeMinutes: SNOOZE_MINUTES },
});

function dated(title: string, date: Date) {
  const day = dayOf(date);
  const slot = timeOf(date);
  return Notifications.scheduleNotificationAsync({
    identifier: `date-${day}-${slot}`,
    content: content(title, day, slot),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });
}

function daily(title: string, slot: string) {
  const [hour, minute] = slot.split(':').map(Number);
  return Notifications.scheduleNotificationAsync({
    identifier: `daily-${slot}`,
    content: content(title, '', slot),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
  });
}

export async function cancelAll() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
  native.setTaken([]);
  native.log('tudo cancelado');
}

export async function timeZoneTest() {
  await cancelAll();
  await dated('Fuso: com data', inMinutes(65));
  await daily('Fuso: diário', timeOf(inMinutes(66)));
  native.log(`teste do fuso preparado: ${timeOf(inMinutes(65))} e ${timeOf(inMinutes(66))}`);
}

export async function snoozeTest() {
  await cancelAll();
  await dated('Remédio A', inMinutes(1));
  await dated('Remédio B', inMinutes(2));
  native.log('teste de adiar preparado');
}

export async function filterTest() {
  await cancelAll();
  const [taken, takenDaily, control] = [2, 3, 4].map(inMinutes);
  native.setTaken([`${dayOf(taken)} ${timeOf(taken)}`, `${dayOf(takenDaily)} ${timeOf(takenDaily)}`]);
  await dated('NÃO deveria aparecer', taken);
  await daily('NÃO deveria aparecer', timeOf(takenDaily));
  await dated('Este deve aparecer', control);
  native.log('teste da dose já registrada preparado');
}

/** 60 dias, com os horários que forem precisos, a partir de amanhã. */
export async function limitTest(total: number) {
  await cancelAll();
  const start = Date.now();
  let accepted = 0;
  let failure = 'nenhuma';
  try {
    for (; accepted < total; accepted += 1) {
      const date = new Date();
      date.setDate(date.getDate() + 1 + (accepted % 60));
      date.setHours(6 + Math.floor(accepted / 60), 0, 0, 0);
      await dated('Limite', date);
    }
  } catch (error) {
    // Só aqui a mensagem é registrada: a prova usa dados de mentira.
    failure = error instanceof Error ? error.message : 'desconhecida';
  }
  const stored = (await Notifications.getAllScheduledNotificationsAsync()).length;
  native.log(`limite: pedidos ${total}, aceitos ${accepted}, guardados na biblioteca ${stored}, em ${Date.now() - start} ms, falha: ${failure}`);
}

export async function clockChangeTest() {
  await cancelAll();
  await daily('Diário das 02:30', '02:30');
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(2, 30, 0, 0);
  // O instante vem do dia e do horário; os dados mantêm 02:30.
  await Notifications.scheduleNotificationAsync({
    identifier: `date-${dayOf(date)}-02:30`,
    content: content('Com data, 02:30', dayOf(date), '02:30'),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });
  native.log('teste do relógio adiantado preparado');
}
