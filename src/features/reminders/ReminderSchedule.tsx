import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/features/auth/SessionProvider';
import { readTimeZone, useLocalNow } from '@/features/clock/useLocalNow';
import { useDoses } from '@/features/doses/DosesProvider';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { logError } from '@/lib/logger';

import { clearDeviceReminders, HAS_REMINDERS, syncDeviceReminders } from './device-reminders';
import { readReminderPreferences, type ReminderPreferences } from './reminder-preferences.storage';
import { reminderSync } from './reminder-sync';

const logFailure = (error: unknown) => logError('reminders.sync', error);

/** Mantém os avisos deste aparelho de acordo com os remédios e os registros. Não mostra nada. */
export function ReminderSchedule(): null {
  const uid = useSession().user?.uid ?? null;
  const { list: medications } = useMedications();
  const { list: doses } = useDoses();
  const today = useLocalNow().slice(0, 10);
  const timeZone = readTimeZone();
  const [preferences, setPreferences] = useState<ReminderPreferences | null>(null);
  /** Quantas vezes o app voltou à frente. A pessoa pode ter mudado uma permissão. */
  const [returns, setReturns] = useState(0);

  useEffect(() => {
    if (!HAS_REMINDERS) return;
    void readReminderPreferences().then(setPreferences);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setReturns((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

  const isOff = preferences?.isOn === false;
  useEffect(() => {
    if (isOff) clearDeviceReminders().catch(logFailure);
  }, [isOff]);

  useEffect(() => {
    if (uid === null || preferences?.isOn !== true) return;
    // Lista ainda não lida não é o mesmo que nenhum remédio: até lá, valem os avisos que já estão no aparelho.
    if (medications === null || medications.isPartial || doses === null || doses.isPartial) return;
    const { showsMedications } = preferences;
    const { medications: active, schedules } = medications;
    syncDeviceReminders(
      reminderSync({ uid, medications: active, schedules, records: doses.items, showsMedications, now: new Date(), timeZone }),
    ).catch(logFailure);
  }, [uid, preferences, medications, doses, today, timeZone, returns]);

  return null;
}
