import { useIsFocused } from 'expo-router';
import { type ReactNode, useContext } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { tokens } from '@/theme/tokens';
import { useColorScheme } from '@/theme/useColorScheme';

import { Card } from './Card';
import { applyWindowTheme } from './window-theme';
import { Text } from './Text';

export interface DialogProps {
  visible: boolean;
  title: string;
  /** Botão Voltar do Android e Esc. Tocar fora não fecha. */
  onRequestClose: () => void;
  children: ReactNode;
}

/** Substitui o `Alert.alert`, que não faz nada na Web. Quem abre é quem fecha. */
export function Dialog({ visible, title, onRequestClose, children }: DialogProps) {
  const insets = useContext(SafeAreaInsetsContext);
  const isDark = useColorScheme() === 'dark';
  // Aberta outra tela por cima, como a do aviso tocado, a pergunta desta não pode ficar à frente dela.
  const isScreenInFront = useIsFocused();

  return (
    <Modal
      visible={visible && isScreenInFront}
      aria-label={title}
      transparent
      animationType="fade"
      // O diálogo é outra janela do Android, com a própria faixa de botões.
      onShow={() => void applyWindowTheme(isDark)}
      onRequestClose={onRequestClose}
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
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: tokens.spacing.lg }}>
            <Text variant="section">{title}</Text>
            {children}
          </ScrollView>
        </Card>
      </View>
    </Modal>
  );
}
