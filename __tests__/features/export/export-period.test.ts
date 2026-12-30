import { fileNameOf, partsOf, type PeriodDraft, periodErrors, periodOf } from '@/features/export/export-period';

import { version } from '../../../test-utils/schedules';
import { listOf } from '../../../test-utils/today';

const TODAY = '2026-12-28';
const since = (day: string) => listOf([], [version({ effectiveFrom: `${day}T00:00` })]);
const custom = (firstDay: string | null, lastDay: string | null): PeriodDraft => ({ kind: 'custom', firstDay, lastDay });

it.each<[PeriodDraft, object, string]>([
  [{ ...custom(null, null), kind: 'last7' }, { from: '2026-12-22', to: null }, 'doses-2026-12-22_a_2026-12-28.csv'],
  [{ ...custom(null, null), kind: 'last30' }, { from: '2026-11-29', to: null }, 'doses-2026-11-29_a_2026-12-28.csv'],
  [{ ...custom(null, null), kind: 'all' }, { from: null, to: null }, 'doses-2026-12-28.csv'],
  [custom('2026-10-01', '2026-10-31'), { from: '2026-10-01', to: '2026-10-31' }, 'doses-2026-10-01_a_2026-10-31.csv'],
])('%j', (draft, period, name) => {
  expect(periodErrors(draft, TODAY)).toEqual({});
  expect(periodOf(draft, TODAY)).toEqual(period);
  expect(fileNameOf(periodOf(draft, TODAY), TODAY)).toBe(name);
});

it('os dias escolhidos: os dois são pedidos, até hoje e em ordem', () => {
  expect(periodErrors(custom(null, null), TODAY)).toEqual({ firstDay: 'Escolha o primeiro dia.', lastDay: 'Escolha o último dia.' });
  expect(periodErrors(custom('2026-12-29', '2026-12-29'), TODAY)).toEqual({
    firstDay: 'O primeiro dia não pode ser depois de hoje.', lastDay: 'O último dia não pode ser depois de hoje.',
  });
  expect(periodErrors(custom('2026-12-02', '2026-12-01'), TODAY)).toEqual({ lastDay: 'O último dia não pode ser antes do primeiro.' });
  expect(periodErrors(custom(TODAY, TODAY), TODAY)).toEqual({});
});

it('tudo: de 30 em 30 dias até a primeira agenda, e o que houver antes dela de uma vez, mesmo sem o servidor', () => {
  const parts = [
    { from: '2026-11-29', to: null }, { from: '2026-10-30', to: '2026-11-28' }, { from: null, to: '2026-10-29' },
  ];
  expect(partsOf({ from: null, to: null }, since('2026-11-01'), TODAY)).toEqual(parts);
  expect(partsOf({ from: null, to: null }, { ...since('2026-11-01'), isConfirmed: false }, TODAY)).toEqual(parts);
  expect(partsOf({ from: null, to: null }, listOf([], []), TODAY)).toEqual([parts[0], { from: null, to: '2026-11-28' }]);
});

it('um período: do primeiro ao último dia, sem buraco nem sobra', () => {
  const old = since('2020-01-01');
  expect(partsOf({ from: '2026-12-22', to: null }, old, TODAY)).toEqual([{ from: '2026-12-22', to: null }]);
  expect(partsOf({ from: '2026-10-01', to: '2026-10-30' }, old, TODAY)).toEqual([{ from: '2026-10-01', to: '2026-10-30' }]);
  expect(partsOf({ from: '2026-10-01', to: '2026-10-31' }, old, TODAY)).toEqual([
    { from: '2026-10-02', to: '2026-10-31' }, { from: '2026-10-01', to: '2026-10-01' },
  ]);
  // Começa muito antes da primeira agenda.
  expect(partsOf({ from: '0001-01-01', to: '2026-10-31' }, since('2026-10-20'), TODAY)).toEqual([
    { from: '2026-10-02', to: '2026-10-31' }, { from: '0001-01-01', to: '2026-10-01' },
  ]);
});
