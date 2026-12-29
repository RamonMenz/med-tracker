import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { useDeleteMedication } from '@/features/medications/useDeleteMedication';
import type { Medication } from '@/types/models';

export interface DeleteMedicationButtonProps {
  medication: Medication;
  disabled: boolean;
  /** Abre a confirmação de encerrar o uso. `null`: já está encerrado. */
  onStop: (() => void) | null;
  onDeleted: () => void;
}

/** Conta os registros, pede a confirmação e apaga. */
export function DeleteMedicationButton({ medication, disabled, onStop, onDeleted }: DeleteMedicationButtonProps) {
  const { isCounting, isDeleting, isAsking, whatIsErased, message, ask, cancel, confirm } = useDeleteMedication(medication.id);

  async function handleConfirm() {
    if (await confirm()) onDeleted();
  }

  return (
    <>
      <Button label="Apagar remédio" variant="ghost" disabled={disabled} loading={isCounting} onPress={() => void ask()} />
      {message ? <Feedback tone="notice" message={message} /> : null}
      <ConfirmDialog
        visible={isAsking}
        title={`Apagar ${medication.name}?`}
        message={`${whatIsErased} Não dá para desfazer.${onStop ? ' Para só parar de tomar e guardar o histórico, encerre o uso.' : ''}`}
        confirmLabel="Apagar para sempre"
        isDestructive
        alternative={onStop ? { label: 'Encerrar uso', onPress: () => { cancel(); onStop(); } } : undefined}
        isBusy={isDeleting}
        onCancel={cancel}
        onConfirm={() => void handleConfirm()}
      />
    </>
  );
}
