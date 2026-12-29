import { asNeededRecordOf, correctedRecord, recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import type { ExpectedDose } from '@/types/models';

import { version } from '../../test-utils/schedules';

const ZONE = 'America/Sao_Paulo';
const [expected] = expectedDoses([version({ times: ['23:50'], doseLabel: '5 ml' })], '2026-12-28', ZONE) as [ExpectedDose];
const at = (moment: string) => new Date(`${moment}:00-03:00`);

test('registrada depois da meia-noite, a dose continua no dia previsto (B-04)', () => {
  const dose = recordOf(expected, 'Remédio A', ZONE, { status: 'taken', takenAt: at('2026-12-29T00:10'), note: null });
  expect(dose).toEqual({
    id: 'A_2026-12-28_23:50', medicationId: 'A', medicationName: 'Remédio A', doseLabel: '5 ml', day: '2026-12-28', slotTime: '23:50',
    scheduledFor: at('2026-12-28T23:50'), status: 'taken', takenAt: at('2026-12-29T00:10'), timeZone: ZONE, note: null,
  });
  expect(correctedRecord(dose, { status: 'skipped', note: 'enjoo' })).toEqual({ ...dose, status: 'skipped', takenAt: null, note: 'enjoo' });
});

test('"se necessário": o dia é o da hora informada, no fuso do registro, e muda com ela', () => {
  const dose = asNeededRecordOf(
    { id: 'x', medicationId: 'A', medicationName: 'Remédio A', doseLabel: '5 ml', timeZone: ZONE },
    { status: 'taken', takenAt: at('2026-12-28T23:59'), note: null },
  );
  expect(dose).toMatchObject({ id: 'x', day: '2026-12-28', slotTime: null, scheduledFor: null });
  expect(correctedRecord(dose, { status: 'taken', takenAt: at('2026-12-29T00:01'), note: null })).toMatchObject({ id: 'x', day: '2026-12-29' });
});
