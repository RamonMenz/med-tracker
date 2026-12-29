import { DateTime } from 'luxon';

import type { ExpectedDose, LocalDay, LocalTime, Schedule } from '@/types/models';

import { doseIdFor } from './dose-id';

// Nada aqui lê o relógio ou o fuso do aparelho: os dois são parâmetros.

const HOURS_PER_DAY = 24;
/** Horários diferentes num dia, somando todos os remédios (DEC-26). */
export const MAX_TIMES_PER_DAY = 24;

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

/** A decisão mais recente, tenha ou não começado a valer. As versões são de um remédio só. */
export const lastDecided = (versions: Schedule[]): Schedule | null =>
  versions.reduce<Schedule | null>((last, version) => (last && compareDecisions(last, version) > 0 ? last : version), null);

/** Versão que vale num horário: entre as que já tinham começado, a decidida por último. As versões são de um remédio só. */
export function scheduleInForce(versions: Schedule[], day: LocalDay, time: LocalTime): Schedule | null {
  const moment = `${day}T${time}`;
  return lastDecided(versions.filter(({ effectiveFrom }) => effectiveFrom <= moment));
}

/** O Luxon conta a partir de segunda-feira; aqui, 1 é domingo. */
export const weekdayOf = (day: LocalDay) => (DateTime.fromISO(day, { zone: 'utc' }).weekday % 7) + 1;

/** `days` negativo volta no calendário. */
export const addDays = (day: LocalDay, days: number): LocalDay =>
  DateTime.fromISO(day, { zone: 'utc' }).plus({ days }).toFormat('yyyy-MM-dd');

/** `false` para o que não é um dia do calendário, como 31 de fevereiro. O texto pode vir de um endereço digitado. */
export const isCalendarDay = (text: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && DateTime.fromISO(text, { zone: 'utc' }).isValid;

/** O dia e os seguintes, `count` ao todo. */
export const nextDays = (day: LocalDay, count: number): LocalDay[] =>
  Array.from({ length: count }, (_, index) => addDays(day, index));

function hasSlot({ times, weekdays, endDate }: Schedule, day: LocalDay, time: LocalTime): boolean {
  return (
    times.includes(time) &&
    (endDate === null || day <= endDate) &&
    (weekdays === null || weekdays.includes(weekdayOf(day)))
  );
}

/** Versão que pede uma dose neste dia e horário, se houver. As versões são de um remédio só. */
export function scheduleWithDose(versions: Schedule[], day: LocalDay, time: LocalTime): Schedule | null {
  const version = scheduleInForce(versions, day, time);
  return version && hasSlot(version, day, time) ? version : null;
}

/** Instante de um horário local. O que não existe, porque o relógio adiantou, vai para depois do salto: 02:30 → 03:30. */
export function instantOf(day: LocalDay, time: LocalTime, timeZone: string): Date {
  const moment = DateTime.fromISO(`${day}T${time}`, { zone: timeZone });
  if (!moment.isValid) throw new RangeError('Dia, horário ou fuso inválido.');
  return moment.toJSDate();
}

export function groupBy<Key, Item>(items: Item[], keyOf: (item: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** Doses previstas de um dia, de todos os remédios, por horário. */
export function expectedDoses(versions: Schedule[], day: LocalDay, timeZone: string): ExpectedDose[] {
  const doses = [...groupBy(versions, (version) => version.medicationId)].flatMap(([medicationId, ownVersions]) => {
    const times = new Set(ownVersions.flatMap((version) => version.times));
    return [...times].flatMap((slotTime) => {
      const version = scheduleWithDose(ownVersions, day, slotTime);
      if (!version) return [];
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
