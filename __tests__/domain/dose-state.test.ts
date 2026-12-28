import { doseState } from '@/domain/dose-state';

const at = (time: string) => new Date(`2026-12-28T${time}:00Z`);
const dose = { scheduledFor: at('08:00') };

describe('situação da dose', () => {
  it('sem registro: prevista até a hora, "sem registro" depois', () => {
    expect(doseState(dose, undefined, at('07:59'), true)).toBe('expected');
    expect(doseState(dose, undefined, at('08:00'), true)).toBe('expected');
    expect(doseState(dose, undefined, at('08:01'), true)).toBe('unrecorded');
  });

  it.each(['taken', 'skipped'] as const)('com registro (%s), vale o registro, a qualquer hora', (status) => {
    for (const time of ['06:00', '10:00']) {
      expect(doseState(dose, { status }, at(time), true)).toBe(status);
      expect(doseState(dose, { status }, at(time), false)).toBe(status);
    }
  });

  // Caso 10 do plano (SEG-08).
  it('com dados incompletos, é desconhecida, nunca "sem registro"', () => {
    expect(doseState(dose, undefined, at('10:00'), false)).toBe('unknown');
    expect(doseState(dose, undefined, at('06:00'), false)).toBe('unknown');
  });
});
