import type { ReminderAccess } from './reminder-access.native';

// Os lembretes são só do Android (RF-38): na Web, nada disto é chamado.

export const readReminderAccess = async (): Promise<ReminderAccess> => ({ isBlocked: false, canBeLate: false });

export const askToNotify = async (): Promise<boolean> => false;

export const allowNotifications = async (): Promise<void> => undefined;

export const allowExactAlarms = async (): Promise<void> => undefined;
