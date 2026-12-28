import { useState } from 'react';

import { errorCode, logError } from '@/lib/logger';

import { useConsent } from './ConsentProvider';

const NO_RESPONSE_CODES = ['timeout', 'unavailable'];

/** Não muda de tela: com o aceite confirmado, é o app/_layout.tsx que segue. */
export function useAcceptConsent() {
  const { accept } = useConsent();
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function acceptConsent(): Promise<void> {
    setMessage(null);
    setIsSaving(true);
    try {
      await accept();
    } catch (error) {
      logError('privacy.accept', error);
      setMessage(
        NO_RESPONSE_CODES.includes(errorCode(error) ?? '')
          ? 'O servidor não respondeu. Verifique a conexão e tente de novo.'
          : 'Não foi possível guardar sua autorização. Tente de novo.',
      );
    }
    setIsSaving(false);
  }

  return { acceptConsent, isSaving, message };
}
