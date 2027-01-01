import { Pressable, View } from 'react-native';

import { usePalette } from '@/theme/useColorScheme';

import { CheckedIcon, UncheckedIcon } from './icons';
import { Text } from './Text';

export interface CheckboxProps {
  label: string;
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  disabled?: boolean;
}

/** A linha inteira responde ao toque, e o desenho muda de forma, não só de cor. */
export function Checkbox({ label, isChecked, onChange, disabled = false }: CheckboxProps) {
  const palette = usePalette();
  const Icon = isChecked ? CheckedIcon : UncheckedIcon;

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: isChecked, disabled }}
      aria-checked={isChecked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!isChecked)}
      className="min-h-[56px] flex-row flex-wrap items-center gap-3 rounded-2xl border-2 bg-light-surface p-4 dark:bg-dark-surface"
      style={{ borderColor: disabled ? palette.controlBorder : palette.primary }}
    >
      {/* Com zoom de 200%, os dois não cabem lado a lado: o texto desce para a linha de baixo. */}
      <View className="shrink-0">
        <Icon size={28} color={disabled ? palette.muted : palette.primary} aria-hidden />
      </View>
      <View className="shrink grow basis-24">
        <Text variant="label" color={disabled ? palette.muted : undefined}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
