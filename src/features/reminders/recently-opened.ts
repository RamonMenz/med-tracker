import type { TappedReminder } from './reminder-sync';

const WINDOW_MS = 10_000;

let last: { reminder: TappedReminder; at: number } | null = null;

/** Guarda o aviso que acabou de ser aberto. Fica fora da tela, que o Android pode recriar. */
export function rememberOpened(reminder: TappedReminder | null): void {
  last = reminder && { reminder, at: performance.now() };
}

/** O aviso aberto há instantes, ou `null`. */
export const recentlyOpened = (): TappedReminder | null => (last !== null && performance.now() - last.at < WINDOW_MS ? last.reminder : null);
