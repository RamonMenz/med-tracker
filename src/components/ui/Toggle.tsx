import { Pressable, View } from 'react-native';

import { usePalette } from '@/theme/useColorScheme';

import { Text } from './Text';

export interface ToggleProps {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

/**
 * Liga e desliga. A linha inteira responde ao toque. O desenho é nosso porque o Switch do Android
 * fica com o toque para si e, na Web, seria um segundo controle dentro deste.
 */
export function Toggle({ label, value, onChange, disabled = false }: ToggleProps) {
  const palette = usePalette();

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!value)}
      // Com zoom de 200%, os dois não cabem lado a lado: a chave desce para a linha de baixo.
      className="min-h-[48px] flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 py-1"
    >
      <Text color={disabled ? palette.muted : undefined} className="shrink grow basis-24">
        {label}
      </Text>
      <View
        className={`h-8 w-14 justify-center rounded-full px-1 ${value ? 'items-end' : 'items-start'}`}
        style={{ backgroundColor: value ? palette.switchTrackOn : palette.controlBorder }}
      >
        <View className="h-6 w-6 rounded-full" style={{ backgroundColor: palette.switchThumb }} />
      </View>
    </Pressable>
  );
}
