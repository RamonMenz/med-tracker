import type { ReactNode } from 'react';
import { KeyboardAvoidingView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { mainLandmark } from './web-semantics';

/** Fundo e margens do sistema, com o que rola dentro. */
export function ScreenFrame({ isTab, children }: { isTab: boolean; children: ReactNode }) {
  return (
    <SafeAreaView edges={isTab ? ['top', 'left', 'right'] : undefined} className="flex-1 bg-light-bg dark:bg-dark-bg">
      {/* Também no Android: com o app de borda a borda, o sistema não encolhe a tela para o teclado. */}
      <KeyboardAvoidingView {...mainLandmark()} behavior="padding" style={{ flex: 1 }}>
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
