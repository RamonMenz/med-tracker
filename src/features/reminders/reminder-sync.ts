import { planReminders, type ReminderTrigger } from '@/domain/reminder-plan';
import { expectedDoses, groupBy } from '@/domain/schedule';
import type { Dose, ExpectedDose, LocalDay, LocalTime, Medication, Schedule } from '@/types/models';

import { type ReminderContent, reminderContent } from './reminder-content';

export type Slot = { day: LocalDay; slotTime: LocalTime };

/** O que cada aviso leva nos dados. A parte nativa lê `day` e `slotTime` com o app fechado; nunca há nome de remédio aqui. */
export type ReminderData = {
  /** Dono do aviso: o de outra conta não abre nada. */
  uid: string;
  slotTime: LocalTime;
  /** Só no aviso com data e no adiado. O repetido não sabe o dia. */
  day?: LocalDay;
};

/** Um aviso que já tocou: o dia da dose é sempre conhecido. */
export type TappedReminder = Slot & { uid: string };

export type DeviceReminder = { id: string; content: ReminderContent; data: ReminderData; trigger: ReminderTrigger };

/** Como os avisos deste aparelho devem ficar. */
export type ReminderSync = {
  uid: string;
  timeZone: string;
  reminders: DeviceReminder[];
  /** Horários com todas as doses registradas. */
  doneSlots: Slot[];
  /** O aviso de um horário que já tocou ou foi adiado, só com o que falta registrar; `null` se não falta nada. */
  missingAt: (slot: Slot) => ReminderContent | null;
};

type ReminderSyncInput = {
  uid: string;
  medications: Pick<Medication, 'id' | 'name'>[];
  schedules: Schedule[];
  /** Os registros recentes. */
  records: Pick<Dose, 'id' | 'day'>[];
  showsMedications: boolean;
  now: Date;
  timeZone: string;
};

export function reminderSync({ uid, medications, schedules, records, showsMedications, now, timeZone }: ReminderSyncInput): ReminderSync {
  const allNames = new Map([...medications].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(({ id, name }) => [id, name]));
  const names = showsMedications ? allNames : null;
  const versions = schedules.filter(({ medicationId }) => allNames.has(medicationId));
  const recordedDoseIds = new Set(records.map(({ id }) => id));
  const isRecorded = ({ id }: ExpectedDose) => recordedDoseIds.has(id);

  const doneSlots = [...new Set(records.map(({ day }) => day))].flatMap((day) =>
    [...groupBy(expectedDoses(versions, day, timeZone), ({ slotTime }) => slotTime)]
      .filter(([, doses]) => doses.every(isRecorded))
      .map(([slotTime]) => ({ day, slotTime })),
  );

  return {
    uid,
    timeZone,
    reminders: planReminders({ versions, recordedDoseIds, now, timeZone }).map(({ id, slotTime, doses, trigger, isLastBeforeOpening }) => ({
      id,
      content: reminderContent(slotTime, doses, { names, isLastBeforeOpening }),
      data: trigger.type === 'date' ? { uid, slotTime, day: trigger.day } : { uid, slotTime },
      trigger,
    })),
    doneSlots,
    missingAt: ({ day, slotTime }) => {
      const missing = expectedDoses(versions, day, timeZone).filter((dose) => dose.slotTime === slotTime && !isRecorded(dose));
      return missing.length === 0 ? null : reminderContent(slotTime, missing, { names, isLastBeforeOpening: false });
    },
  };
}
