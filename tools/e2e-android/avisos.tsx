import * as Notifications from 'expo-notifications';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { canScheduleExactAlarms, setDoneSlots, SNOOZE_ACTION } from '@/features/reminders/med-reminders.native';
import { type ReminderPreferences, writeReminderPreferences } from '@/features/reminders/reminder-preferences.storage';
import type { ReminderData, Slot } from '@/features/reminders/reminder-sync';

type Order = {
  id: string;
  /** Troca a agenda inteira. Sem `day`, o aviso é diário. */
  reminders?: { slotTime: string; day?: string }[];
  /** Avisos com data a partir deste dia, oito por dia. */
  fill?: { total: number; from: string };
  /** Sem ela, o que já está registrado no aparelho continua. */
  doneSlots?: Slot[];
  /** Liga os lembretes de verdade, que a T-604 porá em Ajustes. Vale quando o app for aberto de novo. */
  preferences?: ReminderPreferences;
};

const CHANNEL = 'reminders';
const CATEGORY = 'reminder';

async function schedule({ slotTime, day }: { slotTime: string; day?: string }) {
  const [hour, minute] = slotTime.split(':').map(Number);
  const data: ReminderData = { uid: 'teste', slotTime, day };
  await Notifications.scheduleNotificationAsync({
    identifier: day ? `date-${day}-${slotTime}` : `daily-${slotTime}`,
    content: { title: 'Hora do remédio', body: slotTime, categoryIdentifier: CATEGORY, data },
    trigger: day
      ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(`${day}T${slotTime}`), channelId: CHANNEL }
      : { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
  });
}

function filling({ total, from }: { total: number; from: string }) {
  const [year, month, date] = from.split('-').map(Number);
  return Array.from({ length: total }, (_, index) => {
    const day = new Date(Date.UTC(year, month - 1, date + Math.floor(index / 8))).toISOString().slice(0, 10);
    return { day, slotTime: `${10 + (index % 8)}:00` };
  });
}

async function apply({ id, reminders, fill, doneSlots, preferences }: Order): Promise<string> {
  const start = Date.now();
  if (preferences) await writeReminderPreferences(preferences);
  if (doneSlots) await setDoneSlots(doneSlots);
  const wanted = fill ? filling(fill) : reminders;
  if (wanted) {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Lembretes', importance: Notifications.AndroidImportance.HIGH });
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: SNOOZE_ACTION, buttonTitle: 'Lembrar em 15 min', options: { opensAppToForeground: false } },
    ]);
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
    for (const reminder of wanted) await schedule(reminder);
  }
  return `Pronto ${id}, alarmes exatos: ${canScheduleExactAlarms() ? 'sim' : 'não'}, ${Date.now() - start} ms`;
}

/** Agenda o que o teste pede no link. O workflow a copia para `app/` só no APK de teste. */
export default function RemindersTestRoute() {
  const { order } = useLocalSearchParams<{ order?: string }>();
  const [result, setResult] = useState('');

  useEffect(() => {
    if (!order) return;
    apply(JSON.parse(order) as Order).then(setResult, (error: unknown) => setResult(`Falhou: ${String(error)}`));
  }, [order]);

  return (
    <Screen>
      <Text variant="title">Avisos</Text>
      <Text>{result}</Text>
    </Screen>
  );
}
