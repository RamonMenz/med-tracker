import { exceedsTimesPerDay, hasAnyDose, medicationUse } from '@/domain/medication-use';
import { intervalTimes } from '@/domain/schedule';
import type { Schedule } from '@/types/models';

import { stopped, version } from '../../test-utils/schedules';

const NOW = '2026-12-28T10:00';
const stageOf = (versions: Schedule[], now = NOW) => medicationUse(versions, now).stage;

describe('situação do remédio', () => {
  it('sem agenda, não diz que está em uso nem que terminou', () => {
    expect(medicationUse([], NOW)).toEqual({ stage: 'unknown' });
  });

  it.each([
    ['no minuto em que começa', '2026-12-28T10:00', 'inUse'],
    ['um minuto antes', '2026-12-28T10:01', 'upcoming'],
    ['amanhã', '2026-12-29T00:00', 'upcoming'],
  ])('%s', (_name, effectiveFrom, stage) => {
    expect(stageOf([version({ effectiveFrom })])).toBe(stage);
  });

  it('o último dia ainda é em uso; o seguinte, não', () => {
    const treatment = [version({ endDate: '2026-12-28' })];
    expect(stageOf(treatment, '2026-12-28T23:59')).toBe('inUse');
    expect(stageOf(treatment, '2026-12-29T00:00')).toBe('ended');
  });

  it('encerrado, e depois retomado', () => {
    const versions = [version(), stopped('2026-12-28T09:00')];
    expect(stageOf(versions)).toBe('ended');
    expect(stageOf([...versions, version({ effectiveFrom: '2026-12-28T09:30' })])).toBe('inUse');
    expect(stageOf([...versions, version({ effectiveFrom: '2027-01-02T00:00' })])).toBe('upcoming');
  });

  it('encerrar antes de começar cancela o começo', () => {
    expect(stageOf([version({ effectiveFrom: '2027-01-02T00:00' }), stopped('2026-12-28T09:00')])).toBe('ended');
  });

  it('com uma mudança marcada para depois, vale a agenda de agora, e a outra fica como a próxima', () => {
    const current = version();
    const next = version({ times: ['09:00'], effectiveFrom: '2027-01-02T00:00' });
    expect(medicationUse([current, next], NOW)).toEqual({ stage: 'inUse', schedule: current, next });
    // Uma decisão mais nova cancela a que ainda não começou.
    const newer = version({ times: ['10:00'], effectiveFrom: NOW });
    expect(medicationUse([current, next, newer], NOW)).toEqual({ stage: 'inUse', schedule: newer, next: null });
  });
});

describe('limite de horários por dia', () => {
  /** `count` horários diferentes, com os minutos dados. */
  const hours = (count: number, minute: string) =>
    Array.from({ length: count }, (_, hour) => `${String(hour).padStart(2, '0')}:${minute}`);
  const others = [version({ medicationId: 'B', times: hours(12, '00') }), version({ medicationId: 'C', times: hours(11, '15') })];
  const exceeds = (change: Partial<Schedule>, base = others) => exceedsTimesPerDay([...base, version(change)], '2026-12-28');

  it('24 cabem, 25 não; horário repetido conta uma vez só', () => {
    expect(exceeds({ times: ['20:00'] })).toBe(false);
    expect(exceeds({ times: ['20:00', '21:00'] })).toBe(true);
    expect(exceeds({ times: ['01:00', '02:00', '20:00'] })).toBe(false);
  });

  it('só conta o que cai no mesmo dia', () => {
    const mondays = [version({ medicationId: 'B', times: hours(12, '00'), weekdays: [2] }), version({ medicationId: 'C', times: hours(12, '15'), weekdays: [2] })];
    expect(exceeds({ times: ['20:00'], weekdays: [3] }, mondays)).toBe(false);
    expect(exceeds({ times: ['20:00'], weekdays: [2, 3] }, mondays)).toBe(true);
  });

  it('vê o dia futuro em que os remédios se encontram', () => {
    const later = [version({ medicationId: 'B', times: hours(12, '00'), effectiveFrom: '2027-03-01T00:00' }), others[1] as Schedule];
    expect(exceeds({ times: ['20:00', '21:00'] }, later)).toBe(true);
    expect(exceeds({ times: ['20:00', '21:00'], endDate: '2027-02-28' }, later)).toBe(false);
    expect(exceeds({ times: ['20:00', '21:00'], endDate: '2027-03-01' }, later)).toBe(true);
  });

  it('um remédio que começa hoje à tarde conta os horários da manhã a partir de amanhã', () => {
    expect(exceeds({ times: ['06:30', '07:30'], effectiveFrom: '2026-12-28T15:00' })).toBe(true);
  });
});

it.each<[string, Partial<Schedule>, boolean]>([
  ['uso contínuo num dia da semana que é hoje, com o horário já passado', { weekdays: [2] }, true],
  ['só hoje, com o horário já passado', { endDate: '2026-12-28' }, false],
  ['só hoje, com um horário por vir', { endDate: '2026-12-28', times: ['08:00', '20:00'] }, true],
  ['de segunda a quarta, tomando às quintas', { endDate: '2026-12-30', weekdays: [5] }, false],
])('pede alguma dose: %s', (_name, change, expected) => {
  expect(hasAnyDose(version({ effectiveFrom: NOW, ...change }))).toBe(expected);
});

it('o começo do uso "a cada 8 horas" respeita o dia escolhido', () => {
  expect(hasAnyDose(version({ kind: 'interval', times: intervalTimes('06:00', 8), intervalHours: 8, effectiveFrom: '2027-01-02T00:00', endDate: '2027-01-02' }))).toBe(true);
});
