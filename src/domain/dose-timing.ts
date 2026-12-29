const MINUTE_MS = 60_000;
const NEAR_MINUTES = 30;
const WORTH_SAYING_MINUTES = 15;

/** Minutos do horário previsto até `moment`, como os mostra um relógio sem segundos. Antes do horário, negativo. */
const minutesFrom = (scheduledFor: Date, moment: Date) => Math.floor((moment.getTime() - scheduledFor.getTime()) / MINUTE_MS);

/** Perto do horário, "Tomei" grava a hora atual; tarde, o app pergunta quando foi; cedo, confirma (DEC-23). */
export function timingOf(scheduledFor: Date, now: Date): 'early' | 'near' | 'late' {
  const minutes = minutesFrom(scheduledFor, now);
  if (Math.abs(minutes) <= NEAR_MINUTES) return 'near';
  return minutes < 0 ? 'early' : 'late';
}

function describeMinutes(total: number): string {
  const [hours, minutes] = [Math.floor(total / 60), total % 60];
  return [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : ''].filter(Boolean).join(' ');
}

/** "2 h 12 min depois do horário". `null` com menos de 15 minutos de diferença. */
export function describeDelay(scheduledFor: Date, takenAt: Date): string | null {
  const minutes = minutesFrom(scheduledFor, takenAt);
  if (Math.abs(minutes) < WORTH_SAYING_MINUTES) return null;
  return `${describeMinutes(Math.abs(minutes))} ${minutes < 0 ? 'antes' : 'depois'} do horário`;
}
