import { DateTime } from 'luxon';

import type { ExpectedDose, LocalDay, LocalTime, Schedule } from '@/types/models';

import { doseIdFor } from './dose-id';

// Nada aqui lê o relógio ou o fuso do aparelho: os dois são parâmetros.

const HOURS_PER_DAY = 24;

/** "A cada 8 horas" a partir das 22:00 → 06:00, 14:00 e 22:00. */
export function intervalTimes(firstTime: LocalTime, intervalHours: number): LocalTime[] {
  const [firstHour, minutes] = firstTime.split(':');
  return Array.from({ length: HOURS_PER_DAY / intervalHours }, (_, index) => {
    const hour = (Number(firstHour) + index * intervalHours) % HOURS_PER_DAY;
    return `${String(hour).padStart(2, '0')}:${minutes}`;
  }).sort();
}

/** Positivo se `a` foi decidida depois de `b`. O `id` só desempata, para a ordem da lista não importar. */
const compareDecisions = (a: Schedule, b: Schedule) =>
  a.createdAt.getTime() - b.createdAt.getTime() || (a.id > b.id ? 1 : -1);

/** Versão que vale num horário: entre as que já tinham começado, a decidida por último. As versões são de um remédio só. */
export function scheduleInForce(versions: Schedule[], day: LocalDay, time: LocalTime): Schedule | null {
  const moment = `${day}T${time}`;
  return versions
    .filter(({ effectiveFrom }) => effectiveFrom <= moment)
    .reduce<Schedule | null>((last, version) => (last && compareDecisions(last, version) > 0 ? last : version), null);
}

/** O Luxon conta a partir de segunda-feira; aqui, 1 é domingo. */
const weekdayOf = (day: LocalDay) => (DateTime.fromISO(day, { zone: 'utc' }).weekday % 7) + 1;

function hasSlot({ times, weekdays, endDate }: Schedule, day: LocalDay, time: LocalTime): boolean {
  return (
    times.includes(time) &&
    (endDate === null || day <= endDate) &&
    (weekdays === null || weekdays.includes(weekdayOf(day)))
  );
}

/** Instante de um horário local. O que não existe, porque o relógio adiantou, vai para depois do salto: 02:30 → 03:30. */
export function instantOf(day: LocalDay, time: LocalTime, timeZone: string): Date {
  const moment = DateTime.fromISO(`${day}T${time}`, { zone: timeZone });
  if (!moment.isValid) throw new RangeError('Dia, horário ou fuso inválido.');
  return moment.toJSDate();
}

/** Doses previstas de um dia, de todos os remédios, por horário. */
export function expectedDoses(versions: Schedule[], day: LocalDay, timeZone: string): ExpectedDose[] {
  const byMedication = new Map<string, Schedule[]>();
  for (const version of versions) {
    byMedication.set(version.medicationId, [...(byMedication.get(version.medicationId) ?? []), version]);
  }

  const doses = [...byMedication].flatMap(([medicationId, ownVersions]) => {
    const times = new Set(ownVersions.flatMap((version) => version.times));
    return [...times].flatMap((slotTime) => {
      const version = scheduleInForce(ownVersions, day, slotTime);
      if (!version || !hasSlot(version, day, slotTime)) return [];
      return {
        id: doseIdFor(medicationId, day, slotTime),
        medicationId,
        doseLabel: version.doseLabel,
        day,
        slotTime,
        scheduledFor: instantOf(day, slotTime, timeZone),
      };
    });
  });
  const orderOf = ({ slotTime, medicationId }: ExpectedDose) => `${slotTime} ${medicationId}`;
  return doses.sort((a, b) => (orderOf(a) < orderOf(b) ? -1 : 1));
}
