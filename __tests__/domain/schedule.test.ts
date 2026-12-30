import { DateTime } from 'luxon';

import { addDays, clockShows, expectedDoses, instantOf, intervalTimes, scheduleInForce } from '@/domain/schedule';
import type { Schedule } from '@/types/models';

import { randomFrom, stopped, version } from '../../test-utils/schedules';

const SAO_PAULO = 'America/Sao_Paulo';
const NEW_YORK = 'America/New_York';

const slots = (versions: Schedule[], day: string, timeZone = SAO_PAULO) =>
  expectedDoses(versions, day, timeZone).map(({ medicationId, slotTime }) => `${medicationId} ${slotTime}`);
/** Instante previsto, em UTC, de cada dose do dia. */
const instants = (versions: Schedule[], day: string, timeZone: string) =>
  expectedDoses(versions, day, timeZone).map(({ scheduledFor }) => scheduledFor.toISOString().slice(0, 16));

describe('horários a cada tantas horas', () => {
  it.each([
    ['06:00', 8, ['06:00', '14:00', '22:00']],
    ['22:00', 8, ['06:00', '14:00', '22:00']],
    ['07:30', 12, ['07:30', '19:30']],
    ['23:15', 6, ['05:15', '11:15', '17:15', '23:15']],
    ['01:00', 4, ['01:00', '05:00', '09:00', '13:00', '17:00', '21:00']],
  ])('%s, a cada %i horas', (first, hours, times) => {
    expect(intervalTimes(first, hours)).toEqual(times);
  });
});

describe('dose prevista', () => {
  it('leva o identificador, a quantidade e o instante', () => {
    expect(expectedDoses([version()], '2026-12-28', SAO_PAULO)).toEqual([
      {
        id: 'A_2026-12-28_08:00',
        medicationId: 'A',
        doseLabel: '1 comprimido',
        day: '2026-12-28',
        slotTime: '08:00',
        scheduledFor: new Date('2026-12-28T11:00:00Z'),
      },
    ]);
  });

  it('não existe sem agenda nem em "se necessário"', () => {
    expect(slots([], '2026-12-28')).toEqual([]);
    expect(slots([version({ kind: 'asNeeded', times: [] })], '2026-12-28')).toEqual([]);
  });

  it('recusa fuso ou dia que não existe', () => {
    expect(() => instantOf('2026-12-28', '08:00', 'Marte/Base')).toThrow(RangeError);
    expect(() => instantOf('2026-02-30', '08:00', SAO_PAULO)).toThrow(RangeError);
  });
});

describe('caso 1: começo e fim', () => {
  const treatment = [version({ effectiveFrom: '2026-12-28T00:00', endDate: '2027-01-05' })];

  it.each([
    ['2026-12-27', []],
    ['2026-12-28', ['A 08:00']],
    ['2027-01-05', ['A 08:00']],
    ['2027-01-06', []],
  ])('%s', (day, expected) => {
    expect(slots(treatment, day)).toEqual(expected);
  });

  it('um remédio cadastrado às 10:00 não tem a dose das 08:00 daquele dia', () => {
    const twice = [version({ times: ['08:00', '20:00'], effectiveFrom: '2026-12-28T10:00' })];
    expect(slots(twice, '2026-12-28')).toEqual(['A 20:00']);
    expect(slots(twice, '2026-12-29')).toEqual(['A 08:00', 'A 20:00']);
  });

  it('o horário exato do começo já vale', () => {
    expect(slots([version({ effectiveFrom: '2026-12-28T08:00' })], '2026-12-28')).toEqual(['A 08:00']);
    expect(slots([version({ effectiveFrom: '2026-12-28T08:01' })], '2026-12-28')).toEqual([]);
  });
});

describe('caso 2: calendário', () => {
  it('vira o mês, o ano e passa por 29 de fevereiro', () => {
    const daily = [version()];
    for (const day of ['2026-12-31', '2027-01-01', '2027-01-31', '2027-02-01', '2028-02-29', '2028-03-01']) {
      expect(slots(daily, day)).toEqual(['A 08:00']);
    }
  });

  it('conta os dias da semana a partir de domingo', () => {
    // 27/12/2026 é domingo.
    const week = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
    for (const [index, day] of week.entries()) {
      const only = [version({ weekdays: [index + 1] })];
      expect(week.filter((other) => slots(only, other).length > 0)).toEqual([day]);
    }
  });
});

describe('caso 3: relógio que muda', () => {
  const daily = (...times: string[]) => [version({ times, effectiveFrom: '2018-01-01T00:00' })];

  it('horário que não existe vai para depois do salto e mantém a identidade (B-01)', () => {
    const doses = expectedDoses(daily('02:30'), '2027-03-14', NEW_YORK);
    expect(doses).toMatchObject([{ id: 'A_2027-03-14_02:30', scheduledFor: new Date('2027-03-14T07:30:00Z') }]);
    // Sem o erro do gatilho diário do Android, que no dia seguinte toca às 03:30.
    expect(instants(daily('02:30'), '2027-03-15', NEW_YORK)).toEqual(['2027-03-15T06:30']);
  });

  it('horário que se repete gera uma dose só (B-02)', () => {
    const [instant, ...others] = instants(daily('01:30'), '2026-11-01', NEW_YORK);
    expect(others).toEqual([]);
    expect(['2026-11-01T05:30', '2026-11-01T06:30']).toContain(instant);
  });

  it('08:00 continua 08:00 antes e depois da mudança', () => {
    expect(instants(daily('08:00'), '2027-03-13', NEW_YORK)).toEqual(['2027-03-13T13:00']);
    expect(instants(daily('08:00'), '2027-03-14', NEW_YORK)).toEqual(['2027-03-14T12:00']);
  });

  it('São Paulo: sem horário de verão hoje, e com salto à meia-noite em 2018', () => {
    expect(instants(daily('08:00'), '2026-12-28', SAO_PAULO)).toEqual(['2026-12-28T11:00']);
    expect(instants(daily('00:00', '08:00'), '2018-11-04', SAO_PAULO)).toEqual(['2018-11-04T03:00', '2018-11-04T10:00']);
  });
});

it('num ano inteiro, os instantes são os do Luxon, também nos fusos em que o relógio muda', () => {
  const zones = [SAO_PAULO, NEW_YORK, 'America/Santiago', 'Australia/Lord_Howe', 'Africa/Casablanca'];
  const missing = new Set<string>();
  for (const zone of zones) {
    for (let day = '2026-01-01'; day < '2027-01-01'; day = addDays(day, 1)) {
      for (const time of ['00:00', '01:30', '02:30', '12:00', '23:59']) {
        const expected = DateTime.fromISO(`${day}T${time}`, { zone });
        if (instantOf(day, time, zone).getTime() !== expected.toMillis()) throw new Error(`${zone} ${day} ${time}`);
        if (clockShows(day, time, zone) !== (expected.toFormat('HH:mm') === time)) throw new Error(`${zone} ${day} ${time}`);
        if (!clockShows(day, time, zone)) missing.add(`${zone} ${day} ${time}`);
      }
    }
  }
  expect([...missing]).toContain('America/New_York 2026-03-08 02:30');
  // O dia que Samoa pulou inteiro ao mudar de lado na linha da data.
  expect(instantOf('2011-12-30', '08:00', 'Pacific/Apia')).toEqual(DateTime.fromISO('2011-12-30T08:00', { zone: 'Pacific/Apia' }).toJSDate());
  expect(clockShows('2011-12-30', '08:00', 'Pacific/Apia')).toBe(false);
});

describe('caso 4: viagem', () => {
  it('muda o instante, não o dia, o horário nem a identidade (B-03, B-21)', () => {
    const versions = [version()];
    const [home] = expectedDoses(versions, '2026-12-28', SAO_PAULO);
    const [away] = expectedDoses(versions, '2026-12-28', 'Asia/Tokyo');
    expect(away).toEqual({ ...home, scheduledFor: new Date('2026-12-27T23:00:00Z') });
  });
});

describe('caso 5: agenda que muda', () => {
  const first = version({ times: ['08:00', '20:00'] });

  it('a partir de agora: o que já passou no dia fica (B-13)', () => {
    const versions = [first, version({ times: ['09:00', '21:00'], doseLabel: '2 comprimidos', effectiveFrom: '2026-12-28T10:00' })];
    expect(slots(versions, '2026-12-27')).toEqual(['A 08:00', 'A 20:00']);
    expect(slots(versions, '2026-12-28')).toEqual(['A 08:00', 'A 21:00']);
    expect(slots(versions, '2026-12-29')).toEqual(['A 09:00', 'A 21:00']);
    expect(expectedDoses(versions, '2026-12-28', SAO_PAULO).map(({ doseLabel }) => doseLabel)).toEqual([
      '1 comprimido', '2 comprimidos',
    ]);
  });

  it('a partir de amanhã: hoje fica inteiro (B-14)', () => {
    const versions = [first, version({ times: ['21:00'], effectiveFrom: '2026-12-29T00:00' })];
    expect(slots(versions, '2026-12-28')).toEqual(['A 08:00', 'A 20:00']);
    expect(slots(versions, '2026-12-29')).toEqual(['A 21:00']);
  });

  it('encerrar e retomar: o intervalo não tem dose (RF-17)', () => {
    const versions = [first, stopped('2026-12-10T12:00'), version({ effectiveFrom: '2026-12-20T00:00' })];
    expect(slots(versions, '2026-12-10')).toEqual(['A 08:00']);
    expect(slots(versions, '2026-12-15')).toEqual([]);
    expect(slots(versions, '2026-12-20')).toEqual(['A 08:00']);
  });

  it('uma decisão nova passa por cima de outra marcada para depois', () => {
    const versions = [first, version({ times: ['21:00'], effectiveFrom: '2026-12-29T00:00' }), stopped('2026-12-28T12:00')];
    expect(slots(versions, '2026-12-28')).toEqual(['A 08:00']);
    expect(slots(versions, '2026-12-29')).toEqual([]);
  });

  it('duas versões com a mesma hora do servidor: vale sempre a mesma, em qualquer ordem', () => {
    const sameTime = { createdAt: new Date('2026-12-01T00:00:00Z') };
    const [a, b] = [version({ ...sameTime, id: 'a' }), version({ ...sameTime, id: 'b' })];
    expect(scheduleInForce([a, b], '2026-12-28', '08:00')?.id).toBe('b');
    expect(scheduleInForce([b, a], '2026-12-28', '08:00')?.id).toBe('b');
  });
});

describe('caso 6: vários remédios', () => {
  it('no mesmo horário, um só em alguns dias e outro com fim', () => {
    const versions = [
      version({ medicationId: 'C', endDate: '2026-12-29' }),
      version({ medicationId: 'B', weekdays: [2, 4], times: ['08:00', '07:00'] }),
      version(),
    ];
    // Segunda, terça e quarta-feira.
    expect(slots(versions, '2026-12-28')).toEqual(['B 07:00', 'A 08:00', 'B 08:00', 'C 08:00']);
    expect(slots(versions, '2026-12-29')).toEqual(['A 08:00', 'C 08:00']);
    expect(slots(versions, '2026-12-30')).toEqual(['B 07:00', 'A 08:00', 'B 08:00']);
  });
});

describe('sequências ao acaso', () => {
  const DAYS = Array.from({ length: 30 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`);
  const TIMES = ['00:00', '08:00', '12:30', '20:00', '23:59'];

  function randomVersion(random: (limit: number) => number): Schedule {
    const effectiveFrom = `${DAYS[random(30)]}T${TIMES[random(5)]}`;
    if (random(4) === 0) return stopped(effectiveFrom);
    const endIndex = random(60);
    return version({
      times: TIMES.filter(() => random(2) === 0),
      weekdays: random(2) === 0 ? null : [1 + random(7), 1 + random(7)],
      endDate: DAYS[endIndex] && DAYS[endIndex] >= effectiveFrom.slice(0, 10) ? DAYS[endIndex] : null,
      effectiveFrom,
    });
  }

  it('uma mudança nunca altera o que vem antes dela, e depois dela só ela vale', () => {
    const random = randomFrom(20261228);
    const allDoses = (versions: Schedule[]) =>
      DAYS.flatMap((day) => expectedDoses(versions, day, SAO_PAULO)).map((dose) => ({
        ...dose, moment: `${dose.day}T${dose.slotTime}`,
      }));

    for (let sequence = 0; sequence < 60; sequence += 1) {
      let versions: Schedule[] = [];
      for (let step = 0; step < 6; step += 1) {
        const before = allDoses(versions);
        const change = randomVersion(random);
        versions = random(2) === 0 ? [...versions, change] : [change, ...versions];
        const after = allDoses(versions);

        const isPast = ({ moment }: { moment: string }) => moment < change.effectiveFrom;
        expect(after.filter(isPast)).toEqual(before.filter(isPast));
        expect(after.filter((dose) => !isPast(dose))).toEqual(allDoses([change]));
        expect(new Set(after.map(({ id }) => id)).size).toBe(after.length);
      }
    }
  });
});
