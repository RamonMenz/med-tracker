import { z } from 'zod';

import { dateField, dayField, dayTimeField, documentIdField, doseLabelField, timeField } from '@/lib/schema-fields';
import type { Schedule, ScheduleInput } from '@/types/models';

export const MAX_TIMES_PER_MEDICATION = 12;
export const INTERVAL_HOURS = [4, 6, 8, 12] as const;

const HOURS_PER_DAY = 24;
const hasNoRepeats = (values: unknown[]) => new Set(values).size === values.length;

const scheduleInputShape = z.object({
  medicationId: documentIdField,
  kind: z.enum(['fixed', 'interval', 'asNeeded', 'stopped']),
  doseLabel: doseLabelField,
  times: z
    .array(timeField)
    .max(MAX_TIMES_PER_MEDICATION, { message: `Use no máximo ${MAX_TIMES_PER_MEDICATION} horários.` })
    .refine(hasNoRepeats, { message: 'Há dois horários iguais.' }),
  weekdays: z
    .array(z.number().int().min(1).max(7))
    .min(1, { message: 'Escolha pelo menos um dia.' })
    .refine(hasNoRepeats)
    .nullable(),
  intervalHours: z.literal(INTERVAL_HOURS).nullable(),
  effectiveFrom: dayTimeField,
  endDate: dayField.nullable(),
});

type ScheduleShape = z.infer<typeof scheduleInputShape>;

function checkSchedule(schedule: ScheduleShape, context: z.RefinementCtx) {
  const { kind, times, weekdays, intervalHours, effectiveFrom, endDate } = schedule;
  const reject = (path: keyof ScheduleShape, message: string) =>
    context.addIssue({ code: 'custom', path: [path], message });

  const hasTimes = kind === 'fixed' || kind === 'interval';
  if (hasTimes && times.length === 0) reject('times', 'Informe pelo menos um horário.');
  if (!hasTimes && times.length > 0) reject('times', 'Este tipo de uso não tem horário.');
  if (kind !== 'fixed' && weekdays !== null) reject('weekdays', 'Só horários fixos têm dias da semana.');

  if ((kind === 'interval') !== (intervalHours !== null)) {
    reject('intervalHours', 'Informe o intervalo só no uso a cada tantas horas.');
  } else if (intervalHours !== null && times.length * intervalHours !== HOURS_PER_DAY) {
    reject('times', 'Os horários não fecham um dia com esse intervalo.');
  }

  // Datas em AAAA-MM-DD ficam em ordem também como texto.
  if (endDate !== null && endDate < effectiveFrom.slice(0, 10)) reject('endDate', 'O último dia não pode ser antes do início.');
}

const scheduleSchema = scheduleInputShape.extend({ createdAt: dateField }).superRefine(checkSchedule);
const scheduleInputSchema = scheduleInputShape.strict().superRefine(checkSchedule);

/** Documento lido do banco: é `unknown` até passar por aqui. */
export const parseSchedule = (id: string, value: unknown): Schedule => ({ id, ...scheduleSchema.parse(value) });

/** Antes de gravar. As datas são do servidor, e um campo a mais é recusado, como nas rules. */
export const parseScheduleInput = (value: unknown): ScheduleInput => scheduleInputSchema.parse(value);
