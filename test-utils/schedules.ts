import type { Schedule } from '@/types/models';

let created = 0;
/** Versão de agenda para testes. Cada uma é decidida um minuto depois da anterior. */
export function version(change: Partial<Schedule> = {}): Schedule {
  created += 1;
  return {
    id: `v${created}`,
    medicationId: 'A',
    kind: 'fixed',
    doseLabel: '1 comprimido',
    times: ['08:00'],
    weekdays: null,
    intervalHours: null,
    effectiveFrom: '2026-12-01T00:00',
    endDate: null,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, created)),
    ...change,
  };
}

export const stopped = (effectiveFrom: string, medicationId = 'A') =>
  version({ kind: 'stopped', times: [], effectiveFrom, medicationId });

/** Gerador com semente: a mesma sequência em toda execução. */
export function randomFrom(seed: number) {
  let state = seed;
  return (limit: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * limit);
  };
}
