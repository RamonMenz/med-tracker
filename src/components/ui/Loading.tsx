import { ActivityIndicator, View } from 'react-native';

import { usePalette } from '@/theme/useColorScheme';

import { Text } from './Text';

/** Tela inteira de espera. */
export function Loading() {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-light-bg dark:bg-dark-bg">
      <ActivityIndicator color={usePalette().primary} size="large" aria-hidden />
      <Text accessibilityLiveRegion="polite">Carregando…</Text>
    </View>
  );
}
