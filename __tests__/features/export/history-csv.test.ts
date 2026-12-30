import { historyToCsv } from '@/features/export/history-csv';

import { version } from '../../../test-utils/schedules';
import { doses, listOf, medication, ZONE } from '../../../test-utils/today';

const answered = { list: doses(), hasFailed: false };
const daysIn = (csv: string | null) => [...new Set((csv ?? '').split('\r\n').slice(2, -1).map((line) => line.slice(0, 10)))];

it('partes diferentes também saem do dia mais antigo ao mais novo', () => {
  const medications = listOf([medication('A', 'Remédio A')], [version({ medicationId: 'A', effectiveFrom: '2026-11-27T00:00', endDate: '2026-11-30' })]);
  const parts = [{ from: '2026-11-29', to: null, ...answered }, { from: null, to: '2026-11-28', ...answered }];
  const csv = historyToCsv({ parts, recent: null, medications, now: '2026-12-28T10:00', timeZone: ZONE });
  expect(daysIn(csv)).toEqual(['27/11/2026', '28/11/2026', '29/11/2026', '30/11/2026']);
});

it('um período que começa séculos antes da primeira agenda não trava a tela', () => {
  const medications = listOf([medication('A', 'Remédio A')], [version({ medicationId: 'A', effectiveFrom: '2026-12-27T00:00' })]);
  const start = performance.now();
  const csv = historyToCsv({ parts: [{ from: '0001-01-01', to: '2026-12-28', ...answered }], recent: null, medications, now: '2026-12-28T10:00', timeZone: ZONE });
  expect(performance.now() - start).toBeLessThan(1000);
  expect(daysIn(csv)).toEqual(['27/12/2026', '28/12/2026']);
});
