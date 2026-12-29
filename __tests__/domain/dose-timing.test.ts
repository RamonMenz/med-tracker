import { describeDelay, timingOf } from '@/domain/dose-timing';

const SLOT = new Date('2026-12-28T08:00:00Z');
const at = (time: string, day = '2026-12-28') => new Date(`${day}T${time}Z`);

it.each([
  ['07:29:59', 'early'], ['07:30:00', 'near'], ['08:00:00', 'near'], ['08:30:59', 'near'], ['08:31:00', 'late'],
])('às %s, uma dose das 08:00: %s', (time, timing) => {
  expect(timingOf(SLOT, at(time))).toBe(timing);
});

it('diz a diferença a partir de 15 minutos, como a mostra o relógio', () => {
  expect(describeDelay(SLOT, at('08:14:59'))).toBeNull();
  expect(describeDelay(SLOT, at('07:46:00'))).toBeNull();
  expect(describeDelay(SLOT, at('08:15:00'))).toBe('15 min depois do horário');
  expect(describeDelay(SLOT, at('07:45:00'))).toBe('15 min antes do horário');
  expect(describeDelay(SLOT, at('09:00:30'))).toBe('1 h depois do horário');
  expect(describeDelay(SLOT, at('10:12:00'))).toBe('2 h 12 min depois do horário');
  expect(describeDelay(SLOT, at('09:05:00', '2026-12-29'))).toBe('25 h 5 min depois do horário');
});
