import * as Notifications from 'expo-notifications';

import { SNOOZE_ACTION } from './med-reminders';

export const CHANNEL = 'reminders';
export const CATEGORY = 'reminder';

let isPrepared = false;
/** O canal e o botão de adiar. O Android só pede a permissão de avisos de um app que tenha canal. */
export async function prepareChannel(): Promise<void> {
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
