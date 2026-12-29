import type { LocalDateTime, LocalDay, Schedule } from '@/types/models';

import { expectedDoses, MAX_TIMES_PER_DAY, nextDays, scheduleInForce } from './schedule';

/** Situação do remédio. É calculada, nunca gravada. A agenda é a que a justifica. */
export type MedicationUse =
  /** `next`: mudança já decidida que ainda não começou a valer. */
  | { stage: 'inUse'; schedule: Schedule; next: Schedule | null }
  | { stage: 'upcoming' | 'ended'; schedule: Schedule }
  /** Sem agenda legível, não dá para dizer se está em uso. */
  | { stage: 'unknown' };

const splitMoment = (moment: LocalDateTime) => moment.split('T') as [day: string, time: string];

const givesDosesOn = ({ kind, endDate }: Schedule, day: LocalDay) =>
  kind !== 'stopped' && (endDate === null || day <= endDate);

/** As versões são de um remédio só. */
export function medicationUse(versions: Schedule[], now: LocalDateTime): MedicationUse {
  const [today, time] = splitMoment(now);
  const current = scheduleInForce(versions, today, time);
  const upcoming = versions
    .filter((version) => {
      const [day, start] = splitMoment(version.effectiveFrom);
      // Uma decisão mais nova, como encerrar, pode ter cancelado a que começaria depois.
      return version.effectiveFrom > now && givesDosesOn(version, day) && scheduleInForce(versions, day, start) === version;
    })
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))[0];
  if (current && givesDosesOn(current, today)) return { stage: 'inUse', schedule: current, next: upcoming ?? null };
  if (upcoming) return { stage: 'upcoming', schedule: upcoming };
  return current ? { stage: 'ended', schedule: current } : { stage: 'unknown' };
}

const DAYS_PER_WEEK = 7;

/** Se algum dia, de `from` em diante, passa do limite de horários diferentes somando todos os remédios. */
export function exceedsTimesPerDay(versions: Schedule[], from: LocalDay): boolean {
  const starts = versions.map(({ effectiveFrom }) => splitMoment(effectiveFrom)[0]).filter((day) => day > from);
  // A agenda só cresce quando uma versão começa. A semana seguinte passa por todos os dias dela, já completos.
  const days = new Set([from, ...starts].flatMap((day) => nextDays(day, DAYS_PER_WEEK + 1)));
  return [...days].some((day) => {
    const times = expectedDoses(versions, day, 'utc').map(({ slotTime }) => slotTime);
    return new Set(times).size > MAX_TIMES_PER_DAY;
  });
}

/** Se a agenda, sozinha, pede alguma dose. Um período curto pode não ter nenhum dos dias escolhidos. */
export function hasAnyDose(version: Schedule): boolean {
  const [start] = splitMoment(version.effectiveFrom);
  return nextDays(start, DAYS_PER_WEEK + 1).some((day) => expectedDoses([version], day, 'utc').length > 0);
}
