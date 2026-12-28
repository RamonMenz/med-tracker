import { z } from 'zod';

import { dateField, requiredText } from '@/lib/schema-fields';
import type { UserProfile } from '@/types/models';

const consentInputShape = z.object({ version: requiredText(32) });

const userProfileSchema = z.object({
  createdAt: dateField,
  updatedAt: dateField,
  privacyConsent: consentInputShape
    .extend({ acceptedAt: dateField })
    .optional()
    .transform((consent) => consent ?? null),
});

/** Documento lido do banco: é `unknown` até passar por aqui. */
export const parseUserProfile = (value: unknown): UserProfile => userProfileSchema.parse(value);

/** Antes de gravar. A hora do aceite é do servidor. */
export const parseConsentInput = (value: unknown): { version: string } => consentInputShape.strict().parse(value);
