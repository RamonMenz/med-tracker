import type { TappedReminder } from './reminder-sync';

/** Os lembretes são só do Android (RF-38). */
export const HAS_REMINDERS = false;

export const syncDeviceReminders = async (): Promise<void> => undefined;

export const clearDeviceReminders = async (): Promise<void> => undefined;

export const useTappedReminder = (): TappedReminder | null => null;

export const forgetTappedReminder = (): void => undefined;
