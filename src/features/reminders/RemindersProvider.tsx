import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/features/auth/SessionProvider';
import { readTimeZone, useLocalNow } from '@/features/clock/useLocalNow';
import { useDoses } from '@/features/doses/DosesProvider';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { logError } from '@/lib/logger';

import { clearDeviceReminders, HAS_REMINDERS, syncDeviceReminders } from './device-reminders';
import { type ReminderAccess, readReminderAccess } from './reminder-access';
import { readReminderPreferences, type ReminderPreferences, writeReminderPreferences } from './reminder-preferences.storage';
import { reminderSync } from './reminder-sync';

interface Reminders {
  /** `null` até o aparelho responder, na Web e se a escolha não puder ser lida. */
  preferences: ReminderPreferences | null;
  isUnreadable: boolean;
  /** `null` até o Android responder. */
  access: ReminderAccess | null;
  /** Os avisos do aparelho não ficaram como a pessoa escolheu. */
  hasFailed: boolean;
  /** Falha se não puder gravar. */
  save: (preferences: ReminderPreferences) => Promise<void>;
  /** Confere de novo as permissões e refaz os avisos. */
  check: () => Promise<void>;
  /** Na Web: algo mudou aqui, e o celular só acompanha quando o app for aberto nele (RF-38). */
  isPhoneBehind: boolean;
  setIsPhoneBehind: (isPhoneBehind: boolean) => void;
}

const RemindersContext = createContext<Reminders | null>(null);

/** Mantém os avisos deste aparelho de acordo com a escolha da pessoa, os remédios e os registros. */
export function RemindersProvider({ children }: { children: ReactNode }) {
  const uid = useSession().user?.uid ?? null;
  const { list: medications } = useMedications();
  const { list: doses } = useDoses();
  const today = useLocalNow().slice(0, 10);
  const timeZone = readTimeZone();
  const [preferences, setPreferences] = useState<ReminderPreferences | null>(null);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const [access, setAccess] = useState<ReminderAccess | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [isPhoneBehind, setIsPhoneBehind] = useState(false);
  /** Muda a cada conferência, também quando o app volta à frente: a pessoa pode ter mudado uma permissão. */
  const [checks, setChecks] = useState(0);

  const readAccess = useCallback(
    () => readReminderAccess().then(setAccess, (error: unknown) => logError('reminders.readAccess', error)),
    [],
  );
  const check = useCallback(() => {
    setChecks((count) => count + 1);
    return readAccess();
  }, [readAccess]);

  const save = useCallback(async (next: ReminderPreferences) => {
    await writeReminderPreferences(next);
    setPreferences(next);
    setIsUnreadable(false);
  }, []);

  useEffect(() => {
    if (!HAS_REMINDERS) return;
    void readReminderPreferences().then((stored) => {
      setPreferences(stored);
      setIsUnreadable(stored === null);
    });
    void readAccess();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => subscription.remove();
  }, [readAccess, check]);

  /** Só o resultado da mudança mais recente vale. */
  const follow = useCallback((change: Promise<void>) => {
    let isLatest = true;
    change.then(
      () => { if (isLatest) setHasFailed(false); },
      (error: unknown) => {
        logError('reminders.sync', error);
        if (isLatest) setHasFailed(true);
      },
    );
    return () => { isLatest = false; };
  }, []);

  const isOff = preferences?.isOn === false;
  useEffect(() => (isOff ? follow(clearDeviceReminders()) : undefined), [isOff, checks, follow]);

  useEffect(() => {
    if (uid === null || preferences?.isOn !== true) return;
    // Lista ainda não lida não é o mesmo que nenhum remédio: até lá, valem os avisos que já estão no aparelho.
    if (medications === null || medications.isPartial || doses === null || doses.isPartial) return;
    const { showsMedications } = preferences;
    const { medications: active, schedules } = medications;
    return follow(
      syncDeviceReminders(
        reminderSync({ uid, medications: active, schedules, records: doses.items, showsMedications, now: new Date(), timeZone }),
      ),
    );
  }, [uid, preferences, medications, doses, today, timeZone, checks, follow]);

  const reminders = useMemo(
    () => ({ preferences, isUnreadable, access, hasFailed, save, check, isPhoneBehind, setIsPhoneBehind }),
    [preferences, isUnreadable, access, hasFailed, save, check, isPhoneBehind],
  );
  return <RemindersContext value={reminders}>{children}</RemindersContext>;
}

export function useReminders(): Reminders {
  const reminders = useContext(RemindersContext);
  if (reminders === null) throw new Error('useReminders precisa do RemindersProvider.');
  return reminders;
}
