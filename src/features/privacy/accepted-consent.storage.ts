import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

import { logError } from '@/lib/logger';

const acceptedConsentSchema = z.object({ uid: z.string(), version: z.string() });

export type AcceptedConsent = z.infer<typeof acceptedConsentSchema>;

/**
 * Aceite que o servidor já confirmou. Sem esta cópia, o app não abriria sem internet. Ela também diz de quem são
 * os dados guardados neste aparelho.
 */
export const ACCEPTED_CONSENT_KEY = 'accepted-consent';

/** Na dúvida, `null`: o app volta a perguntar ao servidor. */
export async function readAcceptedConsent(): Promise<AcceptedConsent | null> {
  try {
    const stored = await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY);
    return stored === null ? null : acceptedConsentSchema.parse(JSON.parse(stored));
  } catch (error) {
    logError('privacy.readAccepted', error);
    return null;
  }
}

/** Se falhar, o servidor é consultado de novo na próxima abertura. */
export async function writeAcceptedConsent(consent: AcceptedConsent): Promise<void> {
  try {
    await AsyncStorage.setItem(ACCEPTED_CONSENT_KEY, JSON.stringify(consent));
  } catch (error) {
    logError('privacy.writeAccepted', error);
  }
}

export const eraseAcceptedConsent = (): Promise<void> => AsyncStorage.removeItem(ACCEPTED_CONSENT_KEY);
