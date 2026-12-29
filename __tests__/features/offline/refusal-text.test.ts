import { DateTime } from 'luxon';

import { recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { refusalText } from '@/features/offline/refusal-text';
import type { Refusal } from '@/features/offline/unsent-writes';
import type { ExpectedDose } from '@/types/models';

import { version } from '../../../test-utils/schedules';

const [expected] = expectedDoses([version()], '2026-12-28', 'utc') as [ExpectedDose];
const takenAt = DateTime.local(2026, 12, 29, 0, 5).toJSDate();
const dose = recordOf(expected, 'Remédio A', 'utc', { status: 'skipped', note: null });
const stamps = { createdAt: takenAt, updatedAt: takenAt };

test.each<[Refusal, string]>([
  [{ reason: 'medicationGone', dose: null }, 'Uma mudança não foi salva, porque o remédio foi apagado em outro aparelho.'],
  [
    { reason: 'medicationGone', dose },
    'O registro de uma dose não foi salvo, porque o remédio foi apagado em outro aparelho: Remédio A, 28/12/2026 às 08:00.',
  ],
  [
    { reason: 'doseGone', dose: { ...dose, slotTime: null, scheduledFor: null } },
    'Uma correção não foi salva, porque o registro da dose foi apagado em outro aparelho: Remédio A, 28/12/2026.',
  ],
  [
    { reason: 'otherRecord', dose, saved: { ...dose, ...stamps, status: 'taken', takenAt, note: 'com água' } },
    'Esta dose já tinha outro registro, e vale o que já estava lá: Remédio A, 28/12/2026 às 08:00. Ficou como tomada em 29/12/2026 às 00:05, com a observação "com água".',
  ],
  [
    { reason: 'otherRecord', dose, saved: { ...dose, ...stamps } },
    'Esta dose já tinha outro registro, e vale o que já estava lá: Remédio A, 28/12/2026 às 08:00. Ficou como pulada.',
  ],
  [
    { reason: 'kept', dose },
    'O servidor recusou o registro de uma dose: Remédio A, 28/12/2026 às 08:00. Isso continua guardado neste celular, e o app tenta de novo na próxima vez que for aberto.',
  ],
])('recusa %#: diz qual dose e o que ficou', (refusal, text) => expect(refusalText(refusal)).toBe(text));
