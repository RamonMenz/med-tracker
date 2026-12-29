import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, type ScrollViewProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { tokens } from '@/theme/tokens';

import { mainLandmark } from './web-semantics';

export interface ScreenProps extends ScrollViewProps {
  /** Fica parado embaixo, fora da rolagem: o que chega depois na tela não o muda de lugar na hora do toque. */
  footer?: ReactNode;
}

/** Fundo, margens e rolagem de toda tela. */
export function Screen({ children, contentContainerStyle, footer, ...props }: ScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-light-bg dark:bg-dark-bg">
      {/* Também no Android: com o app de borda a borda, o sistema não encolhe a tela para o teclado. */}
      <KeyboardAvoidingView {...mainLandmark()} behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          // Sem isto, com o teclado aberto, o primeiro toque num botão só fecharia o teclado.
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            tokens.page,
            { flexGrow: 1, padding: tokens.spacing.lg, gap: tokens.spacing.lg },
            contentContainerStyle,
          ]}
          {...props}
        >
          {children}
        </ScrollView>
        {footer === undefined ? null : (
          <View className="border-t border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <View className="flex-row flex-wrap gap-2 px-4 py-2" style={tokens.page}>
              {footer}
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
