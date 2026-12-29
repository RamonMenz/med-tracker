import type { LocalDateTime, LocalDay, LocalTime, Schedule, ScheduleInput } from '@/types/models';

import { medicationUse } from './medication-use';
import { expectedDoses, lastDecided, nextDays } from './schedule';

// Todas as versões aqui são de um remédio só.

type NewVersion = ScheduleInput;

/** As versões com mais uma, decidida depois de todas. */
function withNewVersion(versions: Schedule[], version: NewVersion): Schedule[] {
  const createdAt = new Date((lastDecided(versions)?.createdAt.getTime() ?? 0) + 1);
  return [...versions, { ...version, id: 'nova', createdAt }];
}

const doseIdsOn = (versions: Schedule[], day: LocalDay) => expectedDoses(versions, day, 'utc').map(({ id }) => id);

/**
 * Se a mudança, valendo de agora, criaria mais uma dose num dia em que uma dose já pode ter sido tomada (RF-15).
 * Conta também a que passou sem registro: a pessoa pode ter tomado sem registrar.
 */
export function addsDoseToday(
  versions: Schedule[],
  version: NewVersion,
  now: LocalDateTime,
  /** Doses deste remédio registradas hoje, inclusive antes da hora. */
  recordedDoseIds: ReadonlySet<string>,
): boolean {
  const [today, time] = now.split('T') as [LocalDay, LocalTime];
  // Inclui a deste minuto, que a mudança tiraria da agenda.
  const past = expectedDoses(versions, today, 'utc').filter(({ slotTime }) => slotTime <= time);
  const maybeTaken = [...recordedDoseIds, ...past.map(({ id }) => id)];
  if (maybeTaken.length === 0) return false;
  const countOf = (list: Schedule[]) => new Set([...maybeTaken, ...doseIdsOn(list, today)]).size;
  return countOf(withNewVersion(versions, version)) > countOf(versions);
}

/** Tempo que basta para achar a próxima dose de uma agenda semanal. */
const SEARCH_DAYS = 8;

/** As doses depois de agora no primeiro dia que tiver alguma, se a versão for salva. Contam as da agenda antiga que ainda valerem hoje. */
export function nextDosesWith(versions: Schedule[], version: NewVersion, now: LocalDateTime): { day: LocalDay; slotTimes: LocalTime[] } | null {
  const all = withNewVersion(versions, version);
  for (const day of nextDays(now.slice(0, 10), SEARCH_DAYS)) {
    const slotTimes = expectedDoses(all, day, 'utc').map(({ slotTime }) => slotTime).filter((slotTime) => `${day}T${slotTime}` > now);
    if (slotTimes.length > 0) return { day, slotTimes };
  }
  return null;
}

/** Encerrar o uso: nenhuma dose a partir de `now`. */
export const stopVersion = ({ medicationId, doseLabel }: Pick<Schedule, 'medicationId' | 'doseLabel'>, now: LocalDateTime): NewVersion => ({
  medicationId,
  kind: 'stopped',
  doseLabel,
  times: [],
  weekdays: null,
  intervalHours: null,
  effectiveFrom: now,
  endDate: null,
});

/**
 * O que gravar para a versão valer, na ordem. Adiar um começo exige também cancelar o anterior: sem isso, a agenda
 * antiga valeria do começo dela até o novo.
 */
export function versionsToSave(versions: Schedule[], version: NewVersion, now: LocalDateTime): NewVersion[] {
  const use = medicationUse(versions, now);
  const isPostponed = use.stage === 'upcoming' && use.schedule.effectiveFrom < version.effectiveFrom;
  return isPostponed ? [stopVersion(use.schedule, now), version] : [version];
}
