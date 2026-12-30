import { requireNativeModule } from 'expo';

import type { LocalDay, LocalTime } from '@/types/models';

interface MedRemindersModule {
  canScheduleExactAlarms: () => boolean;
  setDoneSlots: (slots: string[]) => Promise<void>;
}

/** O que cada aviso leva nos dados. A parte nativa lê `day` e `slotTime` com o app fechado; nunca há nome de remédio aqui. */
export type ReminderData = {
  /** Dono do aviso: o de outra conta não abre nada. */
  uid: string;
  slotTime: LocalTime;
  /** Só no aviso com data e no adiado. O repetido não sabe o dia. */
  day?: LocalDay;
};

// Os mesmos valores da parte nativa (`native-modules/med-reminders`).
export const SNOOZE_ACTION = 'snooze';
export const SNOOZED_PREFIX = 'snoozed-';

const nativeModule = () => requireNativeModule<MedRemindersModule>('MedReminders');

/** Sem a permissão "Alarmes e lembretes", os avisos ainda tocam, mas podem atrasar. */
export const canScheduleExactAlarms = () => nativeModule().canScheduleExactAlarms();

/** Horários com todas as doses registradas: o aviso deles não aparece, nem com o app fechado. Troca a lista inteira. */
export const setDoneSlots = (slots: { day: LocalDay; slotTime: LocalTime }[]) =>
  nativeModule().setDoneSlots(slots.map(({ day, slotTime }) => `${day}T${slotTime}`));
