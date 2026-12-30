import { useState } from 'react';

import { logError } from '@/lib/logger';

import { allowExactAlarms, allowNotifications, askToNotify } from './reminder-access';
import type { ReminderPreferences } from './reminder-preferences.storage';
import { useReminders } from './RemindersProvider';

/** Se a escolha guardada não puder ser lida, os nomes ficam de fora até a pessoa dizer que os quer. */
const UNKNOWN: ReminderPreferences = { isOn: null, showsMedications: false };

const NOT_SAVED = 'Não foi possível guardar sua escolha. Tente de novo.';
const NOT_OPENED = 'Não foi possível abrir as configurações do celular. Abra-as e procure por este app.';

/** O que a pessoa pode fazer com os lembretes, no convite, nos avisos e em Ajustes. */
export function useReminderControls() {
  const { preferences, save, check } = useReminders();
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const current = preferences ?? UNKNOWN;

  /** `true` se deu certo. */
  async function run(action: () => Promise<void>, failure: string): Promise<boolean> {
    setMessage(null);
    setIsBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      logError('reminders.control', error);
      setMessage(failure);
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  return {
    current,
    isBusy,
    message,
    /** Mesmo se a pessoa negar a permissão, fica ligado: a tela diz que nada vai tocar e como permitir. */
    turnOn: () =>
      run(async () => {
        await askToNotify();
        await check();
        await save({ ...current, isOn: true });
      }, 'Não foi possível ligar os lembretes. Tente de novo.'),
    turnOff: () => run(() => save({ ...current, isOn: false }), NOT_SAVED),
    setShowsMedications: (showsMedications: boolean) => run(() => save({ ...current, showsMedications }), NOT_SAVED),
    allowNotifications: () => run(() => allowNotifications().then(check), NOT_OPENED),
    allowExactAlarms: () => run(allowExactAlarms, NOT_OPENED),
  };
}
