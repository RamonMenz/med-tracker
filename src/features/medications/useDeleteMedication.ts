import { useState } from 'react';

import { useSession } from '@/features/auth/SessionProvider';
import { useReminders } from '@/features/reminders/RemindersProvider';
import { logError } from '@/lib/logger';

import { countDoses } from './medication-deletion.repo';
import { useMedications } from './MedicationsProvider';

function describeErased(count: number | null): string {
  if (count === null) return 'O remédio, os horários e todo o histórico de doses dele serão apagados.';
  if (count === 0) return 'O remédio e os horários serão apagados. Ele não tem nenhum registro de dose.';
  return `O remédio, os horários e ${count === 1 ? '1 registro de dose' : `${count} registros de dose`} serão apagados.`;
}

/** Pedir, confirmar e apagar um remédio, na tela dele. */
export function useDeleteMedication(medicationId: string) {
  const uid = useSession().user?.uid ?? null;
  const { deleteMedication } = useMedications();
  const { setIsPhoneBehind } = useReminders();
  const [isCounting, setIsCounting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [whatIsErased, setWhatIsErased] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function ask() {
    if (uid === null) return;
    setMessage(null);
    setIsCounting(true);
    const count = await countDoses(uid, medicationId).catch((error: unknown) => {
      logError('medications.countDoses', error);
      return null;
    });
    setIsCounting(false);
    setWhatIsErased(describeErased(count));
    setIsAsking(true);
  }

  /** `true` se o servidor aceitou: o resto é apagado mesmo com a tela fechada. */
  async function confirm(): Promise<boolean> {
    setIsDeleting(true);
    const failure = await deleteMedication(medicationId);
    setIsDeleting(false);
    setIsAsking(false);
    setMessage(failure);
    if (failure === null) setIsPhoneBehind(true);
    return failure === null;
  }

  return {
    isCounting,
    isDeleting,
    isAsking,
    whatIsErased,
    message,
    ask,
    cancel: () => setIsAsking(false),
    confirm,
  };
}
