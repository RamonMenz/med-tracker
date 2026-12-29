import { Button } from './Button';
import { Dialog } from './Dialog';
import { Text } from './Text';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  /** Diz o que vai acontecer; ao apagar, diz o que será apagado. */
  message: string;
  /** Nomeia a ação ("Apagar remédio"), nunca só "OK" ou "Sim". */
  confirmLabel: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  /** Uma saída menos drástica, entre cancelar e confirmar. */
  alternative?: { label: string; onPress: () => void };
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** O botão Voltar do Android e o Esc saem sem confirmar. */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  isDestructive = false,
  alternative,
  isBusy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog visible={visible} title={title} onRequestClose={() => (isBusy ? undefined : onCancel())}>
      <Text>{message}</Text>
      {/* Cancelar vem primeiro: na Web, é ele que recebe o foco ao abrir. */}
      <Button label={cancelLabel} variant="secondary" disabled={isBusy} onPress={onCancel} />
      {alternative ? <Button {...alternative} variant="secondary" disabled={isBusy} /> : null}
      <Button label={confirmLabel} variant={isDestructive ? 'destructive' : 'primary'} loading={isBusy} onPress={onConfirm} />
    </Dialog>
  );
}
