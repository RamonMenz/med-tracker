import { z } from 'zod';

import { doseIdFor } from '@/domain/dose-id';
import {
  dateField,
  dayField,
  documentIdField,
  doseLabelField,
  medicationNameField,
  noteField,
  requiredText,
  timeField,
} from '@/lib/schema-fields';
import type { Dose, DoseInput } from '@/types/models';

const MINUTE_MS = 60_000;
/** Folga para relógio adiantado, a mesma das rules. */
export const TAKEN_AT_TOLERANCE_MS = 5 * MINUTE_MS;
const SCHEDULED_FOR_LIMIT_MS = 36 * 60 * MINUTE_MS;

const doseInputShape = z.object({
  id: z.string().min(1),
  medicationId: documentIdField,
  medicationName: medicationNameField,
  doseLabel: doseLabelField,
  day: dayField,
  slotTime: timeField.nullable(),
  scheduledFor: dateField.nullable(),
  status: z.enum(['taken', 'skipped']),
  takenAt: dateField.nullable(),
  timeZone: requiredText(64),
  note: noteField,
});

function checkDose(dose: z.infer<typeof doseInputShape>, context: z.RefinementCtx) {
  const { id, medicationId, day, slotTime, scheduledFor, status, takenAt } = dose;
  const reject = (path: keyof typeof dose, message: string) =>
    context.addIssue({ code: 'custom', path: [path], message });

  if ((status === 'taken') !== (takenAt !== null)) reject('takenAt', 'Só a dose tomada tem hora.');
  if ((slotTime === null) !== (scheduledFor === null)) reject('scheduledFor', 'Horário e instante previstos andam juntos.');
  if (slotTime === null && status !== 'taken') reject('status', 'Dose sem horário previsto não pode ser pulada.');
  if (slotTime !== null && id !== doseIdFor(medicationId, day, slotTime)) reject('id', 'Identificador da dose inválido.');
}

const doseSchema = doseInputShape.extend({ createdAt: dateField, updatedAt: dateField }).superRefine(checkDose);
const doseInputSchema = doseInputShape.strict().superRefine(checkDose);

/** Documento lido do banco: é `unknown` até passar por aqui. */
export const parseDose = (id: string, value: unknown): Dose =>
  doseSchema.parse(typeof value === 'object' ? { ...value, id } : value);

/**
 * Antes de gravar. O limite de tempo só vale aqui: com o relógio deste aparelho atrasado, ele
 * esconderia uma dose registrada em outro. Sem `now`, para reler o que já passou por aqui.
 */
export function parseDoseInput(value: unknown, now: Date | null): DoseInput {
  const isWithin = (date: Date | null, limit: number) =>
    date === null || now === null || date.getTime() <= now.getTime() + limit;
  return doseInputSchema
    .refine(({ takenAt }) => isWithin(takenAt, TAKEN_AT_TOLERANCE_MS), {
      path: ['takenAt'],
      message: 'A hora da dose não pode estar no futuro.',
    })
    .refine(({ scheduledFor }) => isWithin(scheduledFor, SCHEDULED_FOR_LIMIT_MS), {
      path: ['scheduledFor'],
      message: 'Ainda é cedo para registrar esta dose.',
    })
    .parse(value);
}
