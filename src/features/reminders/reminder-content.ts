import type { ReminderDose } from '@/domain/reminder-plan';
import type { LocalTime } from '@/types/models';

export type ReminderContent = { title: string; body: string | null };

const MAX_LISTED = 5;
const REOPEN = 'Abra o app para continuar recebendo os lembretes.';

/** `names`: nome de cada remédio, na ordem de mostrar; `null` para não citar nenhum. */
export function reminderContent(
  slotTime: LocalTime,
  doses: ReminderDose[],
  { names, isLastBeforeOpening }: { names: ReadonlyMap<string, string> | null; isLastBeforeOpening: boolean },
): ReminderContent {
  const lines: string[] = [];
  if (names !== null) {
    const labels = new Map(doses.map(({ medicationId, doseLabel }) => [medicationId, doseLabel]));
    const listed = [...names].filter(([id]) => labels.has(id)).map(([id, name]) => `${name}, ${labels.get(id)}`);
    lines.push(...listed.slice(0, MAX_LISTED));
    if (listed.length > MAX_LISTED) lines.push(`e mais ${listed.length - MAX_LISTED}`);
  }
  if (isLastBeforeOpening) lines.push(REOPEN);
  return { title: `Hora do remédio: ${slotTime}`, body: lines.join('\n') || null };
}
