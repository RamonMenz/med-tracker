import { ScrollView, type ScrollViewProps } from 'react-native';

import { tokens } from '@/theme/tokens';

import { ScreenFrame } from './ScreenFrame';

export interface ScreenProps extends ScrollViewProps {
  /** A tela é uma aba: a margem de baixo fica por conta da barra. */
  isTab?: boolean;
}

/** Fundo, margens e rolagem de toda tela. */
export function Screen({ children, contentContainerStyle, isTab = false, ...props }: ScreenProps) {
  return (
    <ScreenFrame isTab={isTab}>
      <ScrollView
        // Sem isto, com o teclado aberto, o primeiro toque num botão só fecharia o teclado.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[tokens.page, tokens.screen, contentContainerStyle]}
        {...props}
      >
        {children}
      </ScrollView>
    </ScreenFrame>
  );
}
