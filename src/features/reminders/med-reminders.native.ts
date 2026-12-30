import { requireNativeModule } from 'expo';

import type { Slot } from './reminder-sync';

interface MedRemindersModule {
  canScheduleExactAlarms: () => boolean;
  openExactAlarmSettings: () => void;
  setDoneSlots: (slots: string[]) => Promise<void>;
  rebuild: () => Promise<void>;
}

// Os mesmos valores da parte nativa (`native-modules/med-reminders`).
export const SNOOZE_ACTION = 'snooze';
export const SNOOZED_PREFIX = 'snoozed-';

const nativeModule = () => requireNativeModule<MedRemindersModule>('MedReminders');

/** Sem a permissão "Alarmes e lembretes", os avisos ainda tocam, mas podem atrasar. */
export const canScheduleExactAlarms = () => nativeModule().canScheduleExactAlarms();

/** Abre a tela do Android com essa permissão, já neste app. */
export const openExactAlarmSettings = () => nativeModule().openExactAlarmSettings();

/** Horários com todas as doses registradas: o aviso deles não aparece, nem com o app fechado. Troca a lista inteira. */
export const setDoneSlots = (slots: Slot[]) =>
  nativeModule().setDoneSlots(slots.map(({ day, slotTime }) => `${day}T${slotTime}`));

/**
 * Entrega de novo ao Android tudo o que a biblioteca tem guardado, em menos de um segundo. Ele apaga os alarmes, e a
 * biblioteca não percebe, quando alguém força a parada do app ou retira a permissão de alarmes.
 */
export const rebuildAlarms = () => nativeModule().rebuild();
