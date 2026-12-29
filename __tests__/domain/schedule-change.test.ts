import { medicationUse } from '@/domain/medication-use';
import { expectedDoses, nextDays } from '@/domain/schedule';
import { addsDoseToday, nextDosesWith, stopVersion, versionsToSave } from '@/domain/schedule-change';
import type { Schedule, ScheduleInput } from '@/types/models';

import { randomFrom, version } from '../../test-utils/schedules';

const NOW = '2026-12-28T10:00';
const NONE = new Set<string>();
const input = (change: Partial<Schedule>): ScheduleInput => {
  const { id: _id, createdAt: _createdAt, ...rest } = version({ effectiveFrom: NOW, ...change });
  return rest;
};
/** Como o servidor grava: juntas, com a mesma hora, e identificadores em ordem. */
function save(versions: Schedule[], inputs: ScheduleInput[]): Schedule[] {
  const createdAt = version().createdAt;
  return [...versions, ...inputs.map((data, index) => ({ ...data, id: `s${versions.length}${index}`, createdAt }))];
}
const slots = (versions: Schedule[], day: string) => expectedDoses(versions, day, 'utc').map(({ slotTime }) => slotTime);

describe('mais uma dose hoje (RF-15)', () => {
  const before = [version({ times: ['08:00', '20:00'] })];
  const asks = (times: string[], now = NOW, recorded: ReadonlySet<string> = NONE) => addsDoseToday(before, input({ times, effectiveFrom: now }), now, recorded);

  it.each<[string, string[], string, boolean]>([
    ['o horário que passou foi para mais tarde', ['14:00', '20:00'], NOW, true],
    ['um horário a mais', ['08:00', '14:00', '20:00'], NOW, true],
    ['o horário que falta mudou', ['08:00', '21:00'], NOW, false],
    ['só para amanhã: o horário novo também já passou', ['09:00', '20:00'], NOW, false],
    ['um horário a menos', ['08:00'], NOW, false],
    ['nenhuma dose passou ainda', ['09:00', '14:00', '20:00'], '2026-12-28T07:59', false],
    ['a dose é deste minuto', ['09:00', '20:00'], '2026-12-28T08:00', true],
  ])('%s', (_name, times, now, expected) => {
    expect(asks(times, now)).toBe(expected);
  });

  it('conta a dose tomada antes da hora e retirada da agenda', () => {
    const early = new Set(['A_2026-12-28_20:00']);
    const now = '2026-12-28T07:00';
    expect(asks(['08:00', '21:00'], now)).toBe(false);
    expect(asks(['08:00', '21:00'], now, early)).toBe(true);
  });

  it('começar um uso hoje, sem nenhuma dose antes, não pergunta', () => {
    expect(addsDoseToday([version({ kind: 'asNeeded', times: [] })], input({ times: ['20:00'] }), NOW, NONE)).toBe(false);
  });
});

it('a próxima dose com a mudança, inclusive a da agenda antiga que ainda vale hoje', () => {
  const before = [version({ times: ['08:00', '20:00'] })];
  // A de agora mesmo não conta: a hora dela já chegou.
  expect(nextDosesWith(before, input({ times: ['10:00', '10:01', '14:00'] }), NOW)).toEqual({ day: '2026-12-28', slotTimes: ['10:01', '14:00'] });
  const next = (change: Partial<Schedule>) => nextDosesWith(before, input(change), NOW);
  expect(next({ times: ['14:00'] })).toMatchObject({ day: '2026-12-28', slotTimes: ['14:00'] });
  expect(next({ times: ['14:00'], effectiveFrom: '2026-12-29T00:00' })).toMatchObject({ day: '2026-12-28', slotTimes: ['20:00'] });
  // 28/12/2026 é segunda-feira; toma aos domingos.
  expect(next({ times: ['10:00'], weekdays: [1] })).toMatchObject({ day: '2027-01-03', slotTimes: ['10:00'] });
  expect(next({ kind: 'asNeeded', times: [] })).toBeNull();
});

describe('o que gravar', () => {
  const future = version({ effectiveFrom: '2027-01-05T00:00' });

  it('adiar o começo cancela o anterior, e nenhuma dose aparece no intervalo', () => {
    const postponed = input({ effectiveFrom: '2027-01-10T00:00' });
    const toSave = versionsToSave([future], postponed, NOW);
    expect(toSave).toEqual([{ ...stopVersion(future, NOW) }, postponed]);
    const all = save([future], toSave);
    expect(nextDays('2027-01-04', 8).filter((day) => slots(all, day).length > 0)).toEqual(['2027-01-10', '2027-01-11']);
    expect(medicationUse(all, NOW)).toMatchObject({ stage: 'upcoming', schedule: { effectiveFrom: '2027-01-10T00:00' } });

    // Adiar de novo.
    const again = save(all, versionsToSave(all, input({ effectiveFrom: '2027-01-12T00:00' }), NOW));
    expect(nextDays('2027-01-04', 9).filter((day) => slots(again, day).length > 0)).toEqual(['2027-01-12']);
  });

  it.each(['2027-01-03T00:00', '2027-01-05T00:00', NOW])('adiantar ou manter o começo grava uma versão só: %s', (effectiveFrom) => {
    const earlier = input({ effectiveFrom });
    expect(versionsToSave([future], earlier, NOW)).toEqual([earlier]);
  });

  it('mudar a partir de amanhã não encerra o uso de hoje', () => {
    const current = version({ times: ['20:00'] });
    const change = input({ times: ['21:00'], effectiveFrom: '2026-12-29T00:00' });
    const all = save([current], versionsToSave([current], change, NOW));
    expect([slots(all, '2026-12-28'), slots(all, '2026-12-29')]).toEqual([['20:00'], ['21:00']]);
  });
});

it('RF-17: encerrado e retomado dez dias depois, os dias parados não têm dose', () => {
  const first = version({ times: ['08:00', '20:00'] });
  const stopped = save([first], [stopVersion(first, NOW)]);
  expect([slots(stopped, '2026-12-27'), slots(stopped, '2026-12-28'), slots(stopped, '2026-12-29')]).toEqual([['08:00', '20:00'], ['08:00'], []]);
  const resumed = save(stopped, [input({ times: ['08:00', '20:00'], effectiveFrom: '2027-01-07T09:00' })]);
  expect(nextDays('2026-12-29', 10).map((day) => slots(resumed, day).length)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  expect(slots(resumed, '2026-12-27')).toEqual(['08:00', '20:00']);
});

it('ao acaso: nenhuma sequência de mudanças altera uma dose que já passou, e a última decisão vale', () => {
  for (let seed = 1; seed <= 150; seed += 1) {
    const random = randomFrom(seed);
    const pickTimes = () => [...new Set(Array.from({ length: 1 + random(3) }, () => `${String(random(24)).padStart(2, '0')}:00`))].sort();
    const days = nextDays('2026-12-01', 40);
    let versions = [version({ times: pickTimes(), effectiveFrom: `${days[random(4)]}T00:00` })];
    for (let step = 0; step < 6; step += 1) {
      const dayIndex = 2 + step * 4 + random(3);
      const now = `${days[dayIndex]}T${String(random(24)).padStart(2, '0')}:30`;
      const isBefore = ({ day, slotTime }: { day: string; slotTime: string }) => `${day}T${slotTime}` < now;
      const pastOf = (list: Schedule[]) => days.flatMap((day) => expectedDoses(list, day, 'utc')).filter(isBefore).map(({ id }) => id);
      const past = pastOf(versions);
      const choice = random(4);
      const base = versions[0] as Schedule;
      const start = choice === 1 ? `${days[dayIndex + 1 + random(6)]}T00:00` : now;
      const change = choice === 0 ? stopVersion(base, now) : input({ times: pickTimes(), effectiveFrom: start });
      const stage = medicationUse(versions, now).stage;
      versions = save(versions, versionsToSave(versions, change, now));
      expect(pastOf(versions)).toEqual(past);
      const after = nextDays(start.slice(0, 10), 3).slice(1);
      expect(after.map((day) => slots(versions, day))).toEqual(after.map(() => (choice === 0 ? [] : change.times)));
      // Fora de uso, nada acontece até o começo escolhido.
      if (stage !== 'inUse' && choice === 1) {
        const waiting = days.filter((day) => day > now.slice(0, 10) && day < start.slice(0, 10));
        expect(waiting.flatMap((day) => slots(versions, day))).toEqual([]);
      }
    }
  }
});
