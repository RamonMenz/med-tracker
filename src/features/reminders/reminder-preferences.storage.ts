import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

import { logError } from '@/lib/logger';

/** Vale por aparelho, e não por conta (DEC-21). Some ao sair: quem entrar depois escolhe por si. */
export const REMINDER_PREFERENCES_KEY = 'reminder-preferences';

const preferencesSchema = z.object({
  /** `null`: a pessoa ainda não respondeu ao convite. */
  isOn: z.boolean().nullable(),
  /** Nome e quantidade no aviso (RF-35). */
  showsMedications: z.boolean(),
});
export type ReminderPreferences = z.infer<typeof preferencesSchema>;

const INITIAL: ReminderPreferences = { isOn: null, showsMedications: true };

/** `null` se não puder ser lida: não é o mesmo que lembretes desligados, e os avisos ficam como estão. */
export async function readReminderPreferences(): Promise<ReminderPreferences | null> {
  try {
    const stored = await AsyncStorage.getItem(REMINDER_PREFERENCES_KEY);
    return stored === null ? INITIAL : preferencesSchema.parse(JSON.parse(stored));
  } catch (error) {
    logError('reminders.readPreferences', error);
    return null;
  }
}

/** Falha se não puder gravar: a pessoa acharia que ligou os lembretes. */
export async function writeReminderPreferences(preferences: ReminderPreferences): Promise<void> {
  await AsyncStorage.setItem(REMINDER_PREFERENCES_KEY, JSON.stringify(preferences));
}

export const eraseReminderPreferences = (): Promise<void> => AsyncStorage.removeItem(REMINDER_PREFERENCES_KEY);
