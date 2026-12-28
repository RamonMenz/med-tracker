import { z } from 'zod';

import { dateField, medicationNameField, noteField } from '@/lib/schema-fields';
import type { Medication, MedicationInput } from '@/types/models';

const medicationInputShape = z.object({
  name: medicationNameField,
  note: noteField,
  status: z.enum(['active', 'deleting']),
});

const medicationSchema = medicationInputShape.extend({ createdAt: dateField, updatedAt: dateField });

/** Documento lido do banco: é `unknown` até passar por aqui. */
export const parseMedication = (id: string, value: unknown): Medication => ({ id, ...medicationSchema.parse(value) });

/** Antes de gravar. As datas são do servidor, e um campo a mais é recusado, como nas rules. */
export const parseMedicationInput = (value: unknown): MedicationInput => medicationInputShape.strict().parse(value);
