import type { MedicationUse } from '@/domain/medication-use';
import { formatDay, WEEKDAYS } from '@/lib/calendar';
import { listOf } from '@/lib/list-of';
import type { Schedule } from '@/types/models';

/** "Todos os dias: 08:00 e 20:00". */
export function describeSchedule({ kind, times, weekdays, intervalHours }: Pick<Schedule, 'kind' | 'times' | 'weekdays' | 'intervalHours'>): string {
  if (kind === 'stopped') return 'Sem horário';
  if (kind === 'asNeeded') return 'Se necessário, sem horário e sem lembrete';
  const hours = listOf(times);
  if (intervalHours !== null) return `A cada ${intervalHours} horas, todos os dias: ${hours}`;
  if (weekdays === null) return `Todos os dias: ${hours}`;
  const days = listOf(WEEKDAYS.filter(({ number }) => weekdays.includes(number)).map(({ name }) => name));
  return `${days.charAt(0).toUpperCase()}${days.slice(1)}: ${hours}`;
}

/** Mudança já salva que ainda não começou a valer. */
export function describeNextChange(use: MedicationUse): string | null {
  if (use.stage !== 'inUse' || use.next === null) return null;
  return `A partir de ${formatDay(use.next.effectiveFrom.slice(0, 10))}: ${use.next.doseLabel}. ${describeSchedule(use.next)}`;
}

/** Situação em texto. A data de fim também aparece em quem ainda está em uso. */
export function describeUse(use: MedicationUse): string {
  if (use.stage === 'unknown') return 'Não foi possível ler a agenda deste remédio.';
  const { kind, effectiveFrom, endDate } = use.schedule;
  const end = endDate === null ? null : formatDay(endDate);
  if (use.stage === 'ended') return kind === 'stopped' || end === null ? 'Uso encerrado' : `Terminou em ${end}`;
  if (use.stage === 'inUse') return end === null ? 'Em uso' : `Em uso até ${end}`;
  const start = `Começa em ${formatDay(effectiveFrom.slice(0, 10))}`;
  return end === null ? start : `${start} e vai até ${end}`;
}
