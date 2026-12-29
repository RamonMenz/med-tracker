import { weekdayOf } from '@/domain/schedule';
import type { LocalDay } from '@/types/models';

/** Dias da semana como a agenda os guarda: 1 é domingo. */
export const WEEKDAYS = [
  { number: 1, short: 'dom', name: 'domingo' },
  { number: 2, short: 'seg', name: 'segunda' },
  { number: 3, short: 'ter', name: 'terça' },
  { number: 4, short: 'qua', name: 'quarta' },
  { number: 5, short: 'qui', name: 'quinta' },
  { number: 6, short: 'sex', name: 'sexta' },
  { number: 7, short: 'sáb', name: 'sábado' },
] as const;

/** 2026-12-28 → 28/12/2026. */
export const formatDay = (day: LocalDay): string => day.split('-').reverse().join('/');

/** 2026-12-28 → segunda, 28/12/2026. */
export const describeDay = (day: LocalDay): string => `${WEEKDAYS[weekdayOf(day) - 1]?.name}, ${formatDay(day)}`;

/** 2026-12-28 → segunda, 28/12; o ano só aparece quando não é o de hoje (RF-40). */
export const describeRecentDay = (day: LocalDay, today: LocalDay): string => {
  const text = describeDay(day);
  return day.slice(0, 4) === today.slice(0, 4) ? text.slice(0, -5) : text;
};
