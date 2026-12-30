import type { LocalTime } from '@/types/models';

/** 08:00 → 0800, como no endereço da tela do horário. */
export const pathOfTime = (time: LocalTime): string => time.replace(':', '');

/** 0800 → 08:00; `null` se não é um horário. */
export function timeOfSlotPath(path: string): LocalTime | null {
  const [, hour, minute] = /^([01]\d|2[0-3])([0-5]\d)$/.exec(path) ?? [];
  return hour === undefined ? null : `${hour}:${minute}`;
}
