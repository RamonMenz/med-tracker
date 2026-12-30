import { DateTime } from 'luxon';

import { MAX_REMINDERS, planReminders, type PlannedReminder, slotDayOf } from '@/domain/reminder-plan';
import { expectedDoses, instantOf } from '@/domain/schedule';
import type { Schedule } from '@/types/models';

import { randomFrom, stopped, version } from '../../test-utils/schedules';

const SAO_PAULO = 'America/Sao_Paulo';
const NEW_YORK = 'America/New_York';

/** Segunda-feira, 28/12/2026. */
const at = (time: string, day = '2026-12-28', timeZone = SAO_PAULO) => instantOf(day, time, timeZone);

type Options = { recorded?: string[]; now?: Date; timeZone?: string; limit?: number };
const plan = (versions: Schedule[], { recorded = [], now = at('07:00'), timeZone = SAO_PAULO, limit }: Options = {}) =>
  planReminders({ versions, recordedDoseIds: new Set(recorded), now, timeZone, limit });

const ids = (reminders: PlannedReminder[]) => reminders.map(({ id }) => id);
const medications = ({ doses }: PlannedReminder) => doses.map(({ medicationId }) => medicationId).join('+');
const daysFrom = (first: string, count: number) =>
  Array.from({ length: count }, (_, index) => DateTime.fromISO(first, { zone: 'utc' }).plus({ days: index }).toFormat('yyyy-MM-dd'));
const timesOfDay = (count: number) =>
  Array.from({ length: count }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`);

it('o dia de um aviso repetido é o da última vez que o relógio marcou o horário', () => {
  expect(slotDayOf('08:00', at('08:00'), SAO_PAULO)).toBe('2026-12-28');
  expect(slotDayOf('08:00', at('21:00'), SAO_PAULO)).toBe('2026-12-28');
  expect(slotDayOf('23:50', at('00:02'), SAO_PAULO)).toBe('2026-12-27');
});

describe('aviso repetido', () => {
  it('uso contínuo: um diário por horário, com todos os remédios', () => {
    const versions = [version({ times: ['08:00', '20:00'] }), version({ medicationId: 'B', doseLabel: '10 gotas' })];
    expect(plan(versions)).toEqual([
      {
        id: 'daily-08:00',
        slotTime: '08:00',
        doses: [{ medicationId: 'A', doseLabel: '1 comprimido' }, { medicationId: 'B', doseLabel: '10 gotas' }],
        trigger: { type: 'daily' },
        isLastBeforeOpening: false,
      },
      expect.objectContaining({ id: 'daily-20:00', doses: [{ medicationId: 'A', doseLabel: '1 comprimido' }] }),
    ]);
  });

  it('um por dia da semana quando os remédios variam', () => {
    const versions = [version(), version({ medicationId: 'B', weekdays: [2, 4] })];
    const reminders = plan(versions);
    expect(ids(reminders).sort()).toEqual([1, 2, 3, 4, 5, 6, 7].map((weekday) => `weekly-${weekday}-08:00`));
    expect(Object.fromEntries(reminders.map((item) => [item.id.slice(7, 8), medications(item)]))).toEqual({
      1: 'A', 2: 'A+B', 3: 'A', 4: 'A+B', 5: 'A', 6: 'A', 7: 'A',
    });
    expect(ids(plan([version({ weekdays: [2, 4] })]))).toEqual(['weekly-2-08:00', 'weekly-4-08:00']);
  });

  it('não muda com a hora em que o plano é feito', () => {
    expect(plan([version()], { now: at('09:00') })).toEqual(plan([version()], { now: at('07:00') }));
  });

  it('um horário que só começa amanhã não toca hoje', () => {
    const tomorrow = [version({ times: ['21:00'], effectiveFrom: '2026-12-29T00:00' })];
    expect(ids(plan(tomorrow))[0]).toBe('date-2026-12-29-21:00');
    expect(ids(plan(tomorrow, { now: at('21:00') }))).toEqual(['daily-21:00']);
  });

  it('uma mudança que não mexe no horário não o tira do repetido', () => {
    const versions = [
      version({ times: ['08:00', '20:00'] }),
      version({ times: ['08:00', '21:00'], effectiveFrom: '2026-12-29T00:00' }),
      version({ medicationId: 'B', times: ['12:00'], endDate: '2026-12-29' }),
    ];
    expect(ids(plan(versions)).filter((id) => id.startsWith('daily'))).toEqual(['daily-08:00']);
  });
});

describe('aviso com data', () => {
  it('tratamento com fim: um por dia, e o último não pede para abrir o app', () => {
    const reminders = plan([version({ endDate: '2026-12-30' })]);
    expect(ids(reminders)).toEqual(['date-2026-12-28-08:00', 'date-2026-12-29-08:00', 'date-2026-12-30-08:00']);
    expect(reminders[0].trigger).toEqual({ type: 'date', day: '2026-12-28', at: new Date('2026-12-28T11:00:00Z') });
    expect(reminders.some(({ isLastBeforeOpening }) => isLastBeforeOpening)).toBe(false);
  });

  it('o horário que já passou hoje, ou é agora, fica fora', () => {
    const versions = [version({ endDate: '2026-12-29' })];
    expect(ids(plan(versions, { now: at('08:00') }))).toEqual(['date-2026-12-29-08:00']);
  });

  it('início futuro no mesmo horário de um remédio contínuo: 60 dias, e só o último pede para abrir o app', () => {
    const reminders = plan([version(), version({ medicationId: 'B', effectiveFrom: '2027-01-02T00:00' })]);
    expect(reminders).toHaveLength(60);
    expect(reminders.map(medications).indexOf('A+B')).toBe(5);
    expect(reminders.map(({ isLastBeforeOpening }) => isLastBeforeOpening).indexOf(true)).toBe(59);
  });

  it.each([
    ['fim no último dia do plano', { endDate: '2027-02-25' }, false],
    ['fim no dia seguinte ao plano', { endDate: '2027-02-26' }, true],
  ])('%s', (_name, change, isLastBeforeOpening) => {
    expect(plan([version(change)]).at(-1)).toMatchObject({ id: 'date-2027-02-25-08:00', isLastBeforeOpening });
  });

  it('o fim de um tratamento e a volta dele meses depois: o último aviso pede para abrir o app', () => {
    const treatment = version({ endDate: '2026-12-30' });
    const returns = version({ effectiveFrom: '2027-06-01T10:00', weekdays: [3] });
    expect(plan([treatment, returns]).at(-1)).toMatchObject({ id: 'date-2026-12-30-08:00', isLastBeforeOpening: true });
    const cancelled = stopped('2027-01-10T00:00');
    expect(plan([treatment, returns, cancelled]).at(-1)?.isLastBeforeOpening).toBe(false);
  });

  it('horário que não existe daqui a dias: com data, às 03:30 naquele dia e às 02:30 no seguinte (B-01)', () => {
    const versions = [version({ times: ['02:30', '08:00'] })];
    const reminders = plan(versions, { now: at('12:00', '2027-03-10', NEW_YORK), timeZone: NEW_YORK });
    const instants = new Map(reminders.map(({ id, trigger }) => [id, trigger.type === 'date' && trigger.at.toISOString()]));
    expect(instants.get('date-2027-03-14-02:30')).toBe('2027-03-14T07:30:00.000Z');
    expect(instants.get('date-2027-03-15-02:30')).toBe('2027-03-15T06:30:00.000Z');
    expect(ids(reminders)).toContain('daily-08:00');
    // Depois que o dia passa, volta a ser diário.
    const later = plan(versions, { now: at('12:00', '2027-03-14', NEW_YORK), timeZone: NEW_YORK });
    expect(ids(later)).toEqual(['daily-02:30', 'daily-08:00']);
  });
});

describe('caso 7: dose registrada antes da hora (RF-34)', () => {
  const today = 'A_2026-12-28_08:00';

  it('o aviso de hoje some e o de amanhã fica', () => {
    const reminders = ids(plan([version()], { recorded: [today] }));
    expect(reminders[0]).toBe('date-2026-12-29-08:00');
    expect(reminders).toHaveLength(59);
  });

  it('com dois remédios, o aviso cita só o que falta', () => {
    const reminders = plan([version(), version({ medicationId: 'B' })], { recorded: [today] });
    expect(reminders.slice(0, 2).map(medications)).toEqual(['B', 'A+B']);
  });

  it('volta a ser diário depois da hora, ou se o registro for apagado', () => {
    expect(ids(plan([version()], { recorded: [today], now: at('08:01') }))).toEqual(['daily-08:00']);
    expect(ids(plan([version()]))).toEqual(['daily-08:00']);
  });

  it('viagem para oeste: 08:00 se repete, e a dose registrada não avisa de novo (B-21)', () => {
    const now = at('08:05');
    const west = 'America/Los_Angeles';
    expect(ids(plan([version()], { now, timeZone: west }))).toEqual(['daily-08:00']);
    expect(ids(plan([version()], { now, timeZone: west, recorded: [today] }))[0]).toBe('date-2026-12-29-08:00');
  });
});

describe('caso 8: depois do fim ou do encerramento (SEG-07)', () => {
  it('nada para remédio encerrado, terminado ou "se necessário"', () => {
    expect(plan([])).toEqual([]);
    expect(plan([version(), stopped('2026-12-28T06:00')])).toEqual([]);
    expect(plan([version({ endDate: '2026-12-27' })])).toEqual([]);
    expect(plan([version({ kind: 'asNeeded', times: [] })])).toEqual([]);
  });

  it('encerramento marcado: avisa até ele e para', () => {
    const reminders = plan([version(), stopped('2026-12-30T00:00')]);
    expect(ids(reminders)).toEqual(['date-2026-12-28-08:00', 'date-2026-12-29-08:00']);
    expect(reminders.at(-1)?.isLastBeforeOpening).toBe(false);
  });

  it('uso contínuo que ganha data de fim a partir de amanhã: para no fim', () => {
    const reminders = plan([version(), version({ effectiveFrom: '2026-12-29T00:00', endDate: '2026-12-30' })]);
    expect(ids(reminders)).toEqual(['date-2026-12-28-08:00', 'date-2026-12-29-08:00', 'date-2026-12-30-08:00']);
  });

  it('o que já terminou ou foi trocado antes de valer não tira o horário do repetido', () => {
    const finished = version({ medicationId: 'B', endDate: '2026-12-27' });
    const replaced = version({ effectiveFrom: '2026-12-30T00:00', doseLabel: '2 comprimidos' });
    const current = version({ effectiveFrom: '2026-12-28T06:00' });
    expect(ids(plan([finished, version(), replaced, current]))).toEqual(['daily-08:00']);
  });

  it('encerrar um remédio devolve o horário do outro ao repetido', () => {
    const versions = [version(), version({ medicationId: 'B', endDate: '2027-01-10' })];
    expect(ids(plan(versions))[0]).toBe('date-2026-12-28-08:00');
    expect(ids(plan([...versions, stopped('2026-12-28T06:00', 'B')]))).toEqual(['daily-08:00']);
  });
});

describe('caso 9: limite', () => {
  /** Quantos dias inteiros o plano cobre com `dated` horários com data e o resto por dia da semana. */
  function coveredDays(dated: number, total = 24) {
    const times = timesOfDay(total);
    const treatment = version({ times: times.slice(0, dated), endDate: '2027-12-31' });
    const continuous = version({ medicationId: 'B', times: times.slice(dated) });
    const mondays = version({ medicationId: 'C', times: times.slice(dated), weekdays: [2] });
    const reminders = plan([treatment, continuous, mondays], { now: at('23:59', '2026-12-27') });
    expect(reminders.length).toBeLessThanOrEqual(MAX_REMINDERS);
    const lastSlot = times[dated - 1];
    return reminders.filter(({ slotTime, trigger }) => trigger.type === 'date' && slotTime === lastSlot).length;
  }

  it('24 horários com data cobrem 16 dias; até 4, no pior caso, 59 depois de hoje', () => {
    expect(coveredDays(24)).toBe(16);
    for (const dated of [1, 2, 3, 4]) expect(coveredDays(dated)).toBe(59);
  });

  it('com 24 horários por dia, nunca cobre menos de 16 dias', () => {
    for (let dated = 5; dated < 24; dated += 1) expect(coveredDays(dated)).toBeGreaterThanOrEqual(16);
  });

  it('cada horário cortado pelo limite avisa que é o último', () => {
    const reminders = plan([version({ times: ['08:00', '20:00'], endDate: '2027-12-31' })], { limit: 5 });
    expect(reminders.map(({ id, isLastBeforeOpening }) => `${id}${isLastBeforeOpening ? ' último' : ''}`)).toEqual([
      'date-2026-12-28-08:00', 'date-2026-12-28-20:00', 'date-2026-12-29-08:00', 'date-2026-12-29-20:00 último',
      'date-2026-12-30-08:00 último',
    ]);
  });

  it('repetidos demais viram avisos com data, sem deixar horário de fora', () => {
    const versions = [version({ times: ['08:00', '20:00'] }), version({ medicationId: 'B', times: ['08:00', '20:00'], weekdays: [2] })];
    expect(plan(versions, { limit: 14 }).every(({ trigger }) => trigger.type === 'weekly')).toBe(true);
    const reminders = plan(versions, { limit: 13 });
    expect(reminders).toHaveLength(13);
    expect(new Set(reminders.map(({ slotTime }) => slotTime))).toEqual(new Set(['08:00', '20:00']));
  });
});

describe('agendas ao acaso', () => {
  const TIMES = ['00:00', '02:30', '08:00', '20:00'];
  const START = '2027-01-20';
  const SIMULATED = daysFrom(START, 130);

  /** O que o aparelho mostraria em cada dia e horário se o app não fosse mais aberto. */
  function simulate(reminders: PlannedReminder[], now: Date, timeZone: string) {
    const shown = new Map<string, string>();
    for (const { slotTime, trigger, doses } of reminders) {
      const days = trigger.type === 'date' ? [trigger.day] : SIMULATED.filter((day) =>
        (trigger.type === 'daily' || (DateTime.fromISO(day).weekday % 7) + 1 === trigger.weekday) &&
        instantOf(day, slotTime, timeZone) > now);
      for (const day of days) {
        const key = `${day} ${slotTime}`;
        expect(shown.has(key)).toBe(false);
        shown.set(key, JSON.stringify(doses));
      }
    }
    return shown;
  }

  function randomVersions(random: (limit: number) => number): Schedule[] {
    return Array.from({ length: 1 + random(6) }, () => {
      const medicationId = 'ABC'[random(3)];
      const effectiveFrom = random(2) === 0 ? '2026-12-01T00:00' : `${SIMULATED[random(100)]}T${TIMES[random(4)]}`;
      if (random(5) === 0) return stopped(effectiveFrom, medicationId);
      return version({
        medicationId,
        effectiveFrom,
        doseLabel: `${1 + random(2)} comprimido`,
        times: TIMES.filter(() => random(2) === 0),
        weekdays: random(3) === 0 ? [1 + random(7)] : null,
        endDate: random(3) === 0 ? SIMULATED[random(130)] : null,
      });
    });
  }

  it('cada aviso corresponde a doses previstas e sem registro, e nenhum falta antes do limite', () => {
    const random = randomFrom(20261228);
    for (let round = 0; round < 250; round += 1) {
      const versions = randomVersions(random);
      const timeZone = random(2) === 0 ? NEW_YORK : SAO_PAULO;
      const now = at(['00:00', '07:59', '21:00'][random(3)], START, timeZone);
      const limit = [MAX_REMINDERS, 60, 7][random(3)];
      const upcoming = SIMULATED.flatMap((day) => expectedDoses(versions, day, timeZone)).filter((dose) => dose.scheduledFor > now);
      const recorded = new Set(upcoming.slice(0, 12).filter(() => random(4) === 0).map(({ id }) => id));

      const missing = new Map<string, { medicationId: string; doseLabel: string }[]>();
      for (const { id, day, slotTime, medicationId, doseLabel } of upcoming) {
        if (recorded.has(id)) continue;
        const key = `${day} ${slotTime}`;
        missing.set(key, [...(missing.get(key) ?? []), { medicationId, doseLabel }]);
      }

      const reminders = plan(versions, { recorded: [...recorded], now, timeZone, limit });
      expect(reminders.length).toBeLessThanOrEqual(limit);
      expect(new Set(ids(reminders)).size).toBe(reminders.length);
      const shown = simulate(reminders, now, timeZone);
      for (const [key, doses] of shown) expect([key, doses]).toEqual([key, JSON.stringify(missing.get(key))]);

      const lastDate = reminders.flatMap(({ trigger, slotTime }) => (trigger.type === 'date' ? [`${trigger.day} ${slotTime}`] : [])).at(-1);
      const isCut = reminders.length === limit;
      const covered = isCut ? (lastDate ?? '') : `${SIMULATED[59]} 23:59`;
      for (const key of missing.keys()) if (key <= covered) expect(shown.has(key) ? key : `faltou ${key}`).toBe(key);

      // Horário que para antes de acabar o tratamento sempre avisa que é o último.
      for (const slotTime of TIMES) {
        const own = reminders.filter((reminder) => reminder.slotTime === slotTime);
        const isDated = own.at(-1)?.trigger.type === 'date';
        const lastShown = [...shown.keys()].filter((key) => key.endsWith(slotTime)).sort().at(-1) ?? '';
        const continues = [...upcoming].some((dose) => dose.slotTime === slotTime && `${dose.day} ${slotTime}` > lastShown);
        if (isDated && continues) expect(own.at(-1)?.isLastBeforeOpening).toBe(true);
        expect(own.slice(0, -1).some(({ isLastBeforeOpening }) => isLastBeforeOpening)).toBe(false);
      }
    }
  });

  it('monta o plano de 24 horários sem travar', () => {
    const versions = timesOfDay(24).flatMap((time, index) =>
      Array.from({ length: 10 }, (_, change) =>
        version({ medicationId: `M${index}`, times: [time], doseLabel: `${change}`, endDate: '2027-12-31' })));
    const start = performance.now();
    expect(plan(versions)).toHaveLength(MAX_REMINDERS);
    // Cerca de 0,1 s neste computador; a folga evita falha em máquina ocupada.
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});
