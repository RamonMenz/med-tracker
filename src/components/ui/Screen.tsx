import { KeyboardAvoidingView, ScrollView, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { tokens } from '@/theme/tokens';

import { mainLandmark } from './web-semantics';

/** Fundo, margens e rolagem de toda tela. */
export function Screen({ children, contentContainerStyle, ...props }: ScrollViewProps) {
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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
