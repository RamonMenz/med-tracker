import * as Notifications from 'expo-notifications';
import { useMemo } from 'react';
import { z } from 'zod';

import { slotDayOf } from '@/domain/reminder-plan';
import { readTimeZone } from '@/features/clock/useLocalNow';

import { canScheduleExactAlarms, rebuildAlarms, setDoneSlots, SNOOZE_ACTION, SNOOZED_PREFIX } from './med-reminders';
import type { ReminderContent } from './reminder-content';
import type { DeviceReminder, ReminderData, ReminderSync, TappedReminder } from './reminder-sync';

export const HAS_REMINDERS = true;

const CHANNEL = 'reminders';
const CATEGORY = 'reminder';

// Sem isto, o aviso que chega com o app aberto não aparece.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const dataSchema = z.object({ uid: z.string(), slotTime: z.string(), day: z.string().optional() });
/** `null` se não é um lembrete deste app. */
const dataOf = ({ content }: Notifications.NotificationRequest): ReminderData | null => dataSchema.safeParse(content.data).data ?? null;

/** Instante de um aviso com data. Os repetidos não têm. */
const instantOf = ({ trigger }: Notifications.NotificationRequest): number | null =>
  trigger !== null && 'value' in trigger ? Number(trigger.value) : null;

let queue: Promise<unknown> = Promise.resolve();
/** Uma mudança na agenda por vez, na ordem dos pedidos. */
function enqueue(change: () => Promise<void>): Promise<void> {
  const result = queue.then(change);
  queue = result.catch(() => undefined);
  return result;
}

let isPrepared = false;
async function prepare(): Promise<void> {
  if (isPrepared) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Lembretes de remédios',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: SNOOZE_ACTION, buttonTitle: 'Lembrar em 15 min', options: { opensAppToForeground: false } },
  ]);
  isPrepared = true;
}

/** A permissão com que os alarmes foram entregues ao Android. `null`: ainda não foram, desde que o app abriu. */
let exactAlarms: boolean | null = null;
async function restoreAlarms(): Promise<void> {
  const isExact = canScheduleExactAlarms();
  if (isExact === exactAlarms) return;
  await rebuildAlarms();
  exactAlarms = isExact;
}

function schedule(identifier: string, { title, body }: ReminderContent, data: ReminderData, trigger: DeviceReminder['trigger']) {
  const [hour, minute] = data.slotTime.split(':').map(Number);
  const { DAILY, DATE, WEEKLY } = Notifications.SchedulableTriggerInputTypes;
  return Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, data, categoryIdentifier: CATEGORY },
    trigger:
      trigger.type === 'date'
        ? { type: DATE, date: trigger.at, channelId: CHANNEL }
        : trigger.type === 'weekly'
          ? { type: WEEKLY, weekday: trigger.weekday, hour, minute, channelId: CHANNEL }
          : { type: DAILY, hour, minute, channelId: CHANNEL },
  });
}

const saysTheSame = ({ content }: Notifications.NotificationRequest, { title, body }: ReminderContent) =>
  content.title === title && (content.body ?? null) === body;

/** Já está agendado assim. O identificador diz o horário e, no semanal, o dia da semana. */
const isScheduled = (request: Notifications.NotificationRequest | undefined, { content, trigger }: DeviceReminder) =>
  request !== undefined && saysTheSame(request, content) && (trigger.type !== 'date' || instantOf(request) === trigger.at.getTime());

/** Troca só o que mudou: agendar os 400 levou quase 7 s num celular (T-106). */
async function applySync({ uid, reminders, missingAt }: ReminderSync, isLatest: () => boolean): Promise<void> {
  if (!isLatest()) return;
  await prepare();
  await restoreAlarms();
  const wanted = new Set(reminders.map(({ id }) => id));
  const now = Date.now();
  const kept = new Map<string, Notifications.NotificationRequest>();
  const obsolete: string[] = [];
  /** Os adiados não estão no plano: são um pedido da pessoa, e o texto acompanha o que falta registrar. */
  const snoozed: (() => Promise<unknown>)[] = [];

  for (const request of await Notifications.getAllScheduledNotificationsAsync()) {
    const { identifier } = request;
    const data = dataOf(request);
    const day = data?.day;
    const instant = instantOf(request);
    if (data === null || data.uid !== uid) {
      obsolete.push(identifier);
    } else if (identifier.startsWith(SNOOZED_PREFIX) && day !== undefined && instant !== null) {
      const content = missingAt({ day, slotTime: data.slotTime });
      if (content === null) obsolete.push(identifier);
      else if (!saysTheSame(request, content) && instant > now) {
        snoozed.push(() => schedule(identifier, content, data, { type: 'date', day, at: new Date(instant) }));
      }
    } else if (wanted.has(identifier)) {
      kept.set(identifier, request);
    } else if (instant === null || instant > now) {
      // O que já venceu está para tocar. Se as doses dele têm registro, `setDoneSlots` o cala.
      obsolete.push(identifier);
    }
  }

  // Antes de agendar: perto do limite de alarmes, o Android recusa até trocar um que já existe.
  for (const identifier of obsolete) await Notifications.cancelScheduledNotificationAsync(identifier);
  const changes = [
    ...snoozed,
    ...reminders.filter((reminder) => !isScheduled(kept.get(reminder.id), reminder)).map(({ id, content, data, trigger }) => () => schedule(id, content, data, trigger)),
  ];
  let failure: unknown = null;
  for (const change of changes) {
    // Um pedido mais novo refaz a conta. Os avisos mais próximos vêm primeiro.
    if (!isLatest()) return;
    await change().catch((error: unknown) => { failure ??= error; });
  }
  if (failure !== null) throw failure;
}

/** O dono, o dia e o horário de um aviso que já tocou. `null` se não é um lembrete deste app. */
function deliveredReminder({ date, request }: Notifications.Notification, timeZone: string): TappedReminder | null {
  const data = dataOf(request);
  return data && { uid: data.uid, slotTime: data.slotTime, day: data.day ?? slotDayOf(data.slotTime, new Date(date), timeZone) };
}

/** Tira da barra os avisos que não têm mais nada a registrar. */
async function dismissAnswered({ uid, timeZone, missingAt }: ReminderSync): Promise<void> {
  for (const notification of await Notifications.getPresentedNotificationsAsync()) {
    const reminder = deliveredReminder(notification, timeZone);
    if (reminder !== null && (reminder.uid !== uid || missingAt(reminder) === null)) {
      await Notifications.dismissNotificationAsync(notification.request.identifier);
    }
  }
}

let lastRequest = 0;

/** Deixa os avisos deste aparelho como pedido. Se algum não puder ser agendado, os outros são, e a promessa falha. */
export async function syncDeviceReminders(sync: ReminderSync): Promise<void> {
  lastRequest += 1;
  const request = lastRequest;
  await Promise.all([
    // Fora da fila: o aviso pode estar para tocar, e agendar centenas leva segundos.
    setDoneSlots(sync.doneSlots),
    dismissAnswered(sync),
    enqueue(() => applySync(sync, () => request === lastRequest)),
  ]);
}

/** Nenhum aviso agendado nem na barra, de conta nenhuma. */
export async function clearDeviceReminders(): Promise<void> {
  lastRequest += 1;
  await enqueue(async () => {
    await setDoneSlots([]);
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  });
}

/** O aviso que a pessoa tocou, mesmo que o toque tenha aberto o app. `null` se nenhum ou se já foi atendido. */
export function useTappedReminder(): TappedReminder | null {
  const response = Notifications.useLastNotificationResponse();
  return useMemo(
    () =>
      response?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER ? deliveredReminder(response.notification, readTimeZone()) : null,
    [response],
  );
}

/** O toque foi atendido: sem isto, ele abriria a tela de novo. */
export const forgetTappedReminder = (): void => Notifications.clearLastNotificationResponse();
