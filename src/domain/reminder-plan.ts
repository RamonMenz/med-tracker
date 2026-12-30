import { DateTime } from 'luxon';

import type { ExpectedDose, LocalDay, LocalTime, Schedule } from '@/types/models';

import { addDays, clockShows, expectedDoses, groupBy, instantOf, scheduleInForce, scheduleWithDose, weekdayOf } from './schedule';

/** O Android recusa o 501º alarme do app; a folga fica para os adiados. */
export const MAX_REMINDERS = 400;
/** Dias com avisos de data marcada, contando hoje. */
const DATED_DAYS = 60;
const DAYS_PER_WEEK = 7;

export type ReminderTrigger =
  | { type: 'daily' }
  /** 1 é domingo, como no `expo-notifications`. */
  | { type: 'weekly'; weekday: number }
  | { type: 'date'; day: LocalDay; at: Date };

export type ReminderDose = Pick<ExpectedDose, 'medicationId' | 'doseLabel'>;

/** Um aviso por horário, com todos os remédios dele. */
export type PlannedReminder = {
  /** Estável, para trocar no aparelho só o que mudou. */
  id: string;
  slotTime: LocalTime;
  doses: ReminderDose[];
  trigger: ReminderTrigger;
  /** Último aviso deste horário com o tratamento ainda em curso: o texto pede para abrir o app. */
  isLastBeforeOpening: boolean;
};

type ReminderPlanInput = {
  /** Agenda completa dos remédios ativos. */
  versions: Schedule[];
  /** Identificadores das doses já registradas, de hoje em diante. */
  recordedDoseIds: ReadonlySet<string>;
  now: Date;
  timeZone: string;
  limit?: number;
};

const contentOf = (doses: ExpectedDose[]) => doses.map(({ medicationId, doseLabel }) => ({ medicationId, doseLabel }));

/** O que uma versão pede num horário a partir de um dia; `null` se nada. */
function demandOf({ times, doseLabel, weekdays, endDate }: Schedule, slotTime: LocalTime, from: LocalDay): string | null {
  if (!times.includes(slotTime) || (endDate !== null && endDate < from)) return null;
  return JSON.stringify([doseLabel, weekdays && [...weekdays].sort(), endDate]);
}

/** O horário se repete igual para sempre: nenhum remédio dele tem fim nem mudança pela frente. */
function isUnchanging(versions: Schedule[], slotTime: LocalTime, from: LocalDay): boolean {
  return [...groupBy(versions, ({ medicationId }) => medicationId).values()].every((ownVersions) => {
    const current = scheduleInForce(ownVersions, from, slotTime);
    const currentDemand = current && demandOf(current, slotTime, from);
    const upcoming = ownVersions.filter((version) => {
      const [day, time] = version.effectiveFrom.split('T');
      // A que já nasce vencida por uma decisão mais nova nunca vai valer.
      return version.effectiveFrom > `${from}T${slotTime}` && scheduleInForce(ownVersions, day, time) === version;
    });
    return (
      (currentDemand === null || current?.endDate === null) &&
      upcoming.every((version) => demandOf(version, slotTime, from) === currentDemand)
    );
  });
}

function repeatedReminders(slotTime: LocalTime, doses: ExpectedDose[]): PlannedReminder[] {
  const lastDay = addDays(doses[0].day, DAYS_PER_WEEK - 1);
  // O horário não muda: uma semana mostra todos os dias dele.
  const week = [...groupBy(doses.filter(({ day }) => day <= lastDay), ({ day }) => day)].map(([day, dayDoses]) => ({
    weekday: weekdayOf(day),
    doses: contentOf(dayDoses),
  }));
  const [first] = week;
  const isDaily =
    week.length === DAYS_PER_WEEK && week.every((day) => JSON.stringify(day.doses) === JSON.stringify(first.doses));
  if (isDaily) {
    return [{ id: `daily-${slotTime}`, slotTime, doses: first.doses, trigger: { type: 'daily' }, isLastBeforeOpening: false }];
  }
  return week.map(({ weekday, doses: weekdayDoses }) => ({
    id: `weekly-${weekday}-${slotTime}`,
    slotTime,
    doses: weekdayDoses,
    trigger: { type: 'weekly', weekday },
    isLastBeforeOpening: false,
  }));
}

/** Uma versão pede a mesma coisa toda semana: oito dias a partir do começo dela bastam para achar uma dose. */
function hasDoseAfter(versions: Schedule[], slotTime: LocalTime, lastDay: LocalDay): boolean {
  const nextDay = addDays(lastDay, 1);
  return versions.some((version) => {
    if (!version.times.includes(slotTime)) return false;
    const ownVersions = versions.filter(({ medicationId }) => medicationId === version.medicationId);
    const firstDay = version.effectiveFrom.slice(0, 10);
    const start = firstDay > nextDay ? firstDay : nextDay;
    return Array.from({ length: DAYS_PER_WEEK + 1 }, (_, index) => addDays(start, index)).some(
      (day) => scheduleWithDose(ownVersions, day, slotTime) === version,
    );
  });
}

/**
 * Dia da dose de um aviso repetido, que não o sabe: a última vez que o relógio marcou o horário até a entrega. O das
 * 23:50 pode chegar às 00:02. A parte nativa faz a mesma conta (`native-modules/med-reminders`).
 */
export function slotDayOf(slotTime: LocalTime, deliveredAt: Date, timeZone: string): LocalDay {
  const [day, time] = DateTime.fromJSDate(deliveredAt, { zone: timeZone }).toFormat("yyyy-MM-dd'T'HH:mm").split('T');
  return slotTime <= time ? day : addDays(day, -1);
}

/**
 * Avisos a deixar agendados no aparelho.
 *
 * O repetido continua sem abrir o app, mas não sabe parar nem pular um dia. Por isso, só serve ao horário
 * que não muda; os outros recebem avisos com data, os mais próximos primeiro, até o limite.
 */
export function planReminders({
  versions,
  recordedDoseIds,
  now,
  timeZone,
  limit = MAX_REMINDERS,
}: ReminderPlanInput): PlannedReminder[] {
  const today = DateTime.fromJSDate(now, { zone: timeZone }).toFormat('yyyy-MM-dd');
  const upcoming = Array.from({ length: DATED_DAYS }, (_, index) => addDays(today, index))
    .flatMap((day) => expectedDoses(versions, day, timeZone))
    .filter(({ scheduledFor }) => scheduledFor > now);
  const slots = [...groupBy(upcoming, ({ slotTime }) => slotTime)];

  /** O repetido toca já na próxima vez que o relógio marcar o horário, mesmo que a primeira dose seja depois. */
  const nextDayOf = (slotTime: LocalTime) => (instantOf(today, slotTime, timeZone) > now ? today : addDays(today, 1));
  const hasException = (doses: ExpectedDose[]) =>
    doses.some(
      ({ id, day, slotTime }) =>
        recordedDoseIds.has(id) ||
        // Horário que não existe: no dia seguinte, o gatilho diário do Android tocaria uma hora atrasado.
        !clockShows(day, slotTime, timeZone),
    );
  const repeated = slots
    .filter(([slotTime, doses]) => !hasException(doses) && isUnchanging(versions, slotTime, nextDayOf(slotTime)))
    .flatMap(([slotTime, doses]) => repeatedReminders(slotTime, doses));
  // Só com dezenas de horários, acima do que o cadastro aceita. Com data, ao menos os próximos dias ficam completos.
  const kept = repeated.length <= limit ? repeated : [];
  const repeatedSlots = new Set(kept.map(({ slotTime }) => slotTime));

  const pending = upcoming.filter(({ id, slotTime }) => !repeatedSlots.has(slotTime) && !recordedDoseIds.has(id));
  const dated = [...groupBy(pending, ({ day, slotTime }) => `${day}-${slotTime}`).values()].slice(0, limit - kept.length);
  const lastDays = new Map(dated.map(([{ slotTime, day }]) => [slotTime, day]));

  return [
    ...kept,
    ...dated.map((doses): PlannedReminder => {
      const [{ day, slotTime, scheduledFor }] = doses;
      return {
        id: `date-${day}-${slotTime}`,
        slotTime,
        doses: contentOf(doses),
        trigger: { type: 'date', day, at: scheduledFor },
        isLastBeforeOpening: day === lastDays.get(slotTime) && hasDoseAfter(versions, slotTime, day),
      };
    }),
  ];
}
