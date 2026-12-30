import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

import { logError } from '@/lib/logger';

import { canScheduleExactAlarms, openExactAlarmSettings } from './med-reminders';
import { CHANNEL, prepareChannel } from './reminder-channel';

/** O que o Android deixa o app fazer. A pessoa muda isso fora do app, a qualquer hora. */
export type ReminderAccess = {
  /** Nenhum aviso aparece: sem a permissão, ou com as notificações do app ou dos lembretes desligadas. */
  isBlocked: boolean;
  /** Sem a permissão "Alarmes e lembretes". */
  canBeLate: boolean;
};

const canNotify = async () => (await Notifications.getPermissionsAsync()).status === 'granted';

export async function readReminderAccess(): Promise<ReminderAccess> {
  const [isAllowed, channel] = await Promise.all([canNotify(), Notifications.getNotificationChannelAsync(CHANNEL)]);
  return {
    isBlocked: !isAllowed || channel?.importance === Notifications.AndroidImportance.NONE,
    canBeLate: !canScheduleExactAlarms(),
  };
}

/** Mostra a pergunta do Android, se ele ainda deixar. `false` se não havia o que perguntar. */
export async function askToNotify(): Promise<boolean> {
  await prepareChannel();
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (granted || !canAskAgain) return false;
  await Notifications.requestPermissionsAsync();
  return true;
}

/** Nem todo fabricante tem todas as telas: a do app leva às mesmas permissões. */
async function openOrAppSettings(open: () => unknown): Promise<void> {
  try {
    await open();
  } catch (error) {
    logError('reminders.openSettings', error);
    await Linking.openSettings();
  }
}

/** Pergunta ou, se o Android não perguntar mais, abre a tela dele em que se desbloqueiam os avisos. */
export async function allowNotifications(): Promise<void> {
  if (await askToNotify()) return;
  const extras = [{ key: 'android.provider.extra.APP_PACKAGE', value: Constants.expoConfig?.android?.package ?? '' }];
  const isChannelBlocked = await canNotify();
  await openOrAppSettings(() =>
    isChannelBlocked
      ? Linking.sendIntent('android.settings.CHANNEL_NOTIFICATION_SETTINGS', [...extras, { key: 'android.provider.extra.CHANNEL_ID', value: CHANNEL }])
      : Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', extras),
  );
}

export const allowExactAlarms = (): Promise<void> => openOrAppSettings(openExactAlarmSettings);
