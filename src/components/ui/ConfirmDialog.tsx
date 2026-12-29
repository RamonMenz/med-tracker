import { useContext } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { tokens } from '@/theme/tokens';
import { useColorScheme } from '@/theme/useColorScheme';

import { Button } from './Button';
import { Card } from './Card';
import { applyWindowTheme } from './window-theme';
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

/** Substitui o `Alert.alert`, que não faz nada na Web. Quem abre é quem fecha. */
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
  const insets = useContext(SafeAreaInsetsContext);
  const isDark = useColorScheme() === 'dark';

  return (
    <Modal
      visible={visible}
      aria-label={title}
      transparent
      animationType="fade"
      // O diálogo é outra janela do Android, com a própria faixa de botões.
      onShow={() => void applyWindowTheme(isDark)}
      // O botão Voltar do Android e o Esc saem sem confirmar. Tocar fora não fecha.
      onRequestClose={() => (isBusy ? undefined : onCancel())}
    >
      <View
        className="flex-1 items-center justify-center bg-slate-900/60"
        style={{
          paddingTop: (insets?.top ?? 0) + tokens.spacing.xl,
          paddingBottom: (insets?.bottom ?? 0) + tokens.spacing.xl,
          paddingHorizontal: tokens.spacing.xl,
        }}
      >
        <Card accessibilityViewIsModal className="max-h-full w-full max-w-[420px]">
          {/* Com a letra grande, o texto passa da altura da tela: os botões precisam ser alcançáveis. */}
          <ScrollView contentContainerStyle={{ gap: tokens.spacing.lg }}>
            <Text variant="section">{title}</Text>
            <Text>{message}</Text>
            {/* Cancelar vem primeiro: na Web, é ele que recebe o foco ao abrir. */}
            <Button label={cancelLabel} variant="secondary" disabled={isBusy} onPress={onCancel} />
            {alternative ? <Button {...alternative} variant="secondary" disabled={isBusy} /> : null}
            <Button
              label={confirmLabel}
              variant={isDestructive ? 'destructive' : 'primary'}
              loading={isBusy}
              onPress={onConfirm}
            />
          </ScrollView>
        </Card>
      </View>
    </Modal>
  );
}
