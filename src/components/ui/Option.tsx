import { Pressable, View } from 'react-native';

import { usePalette } from '@/theme/useColorScheme';

import { CheckedIcon, ChosenIcon, NotChosenIcon, UncheckedIcon } from './icons';
import { Text } from './Text';
import { pressOnSpace } from './web-semantics';

export interface OptionProps {
  /** `radio`: só uma do grupo. `checkbox`: várias. */
  role: 'radio' | 'checkbox';
  label: string;
  /** Quando o rótulo é uma abreviação: "seg" é lido "segunda". */
  accessibilityLabel?: string;
  /** Segunda linha, lida junto com o rótulo. */
  detail?: string;
  isSelected: boolean;
  onPress: () => void;
}

/** Uma escolha de um `OptionGroup`. O desenho muda de forma, não só de cor. */
export function Option({ role, label, accessibilityLabel = label, detail, isSelected, onPress }: OptionProps) {
  const palette = usePalette();
  const [SelectedIcon, EmptyIcon] = role === 'radio' ? [ChosenIcon, NotChosenIcon] : [CheckedIcon, UncheckedIcon];
  const Icon = isSelected ? SelectedIcon : EmptyIcon;

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={detail === undefined ? accessibilityLabel : `${accessibilityLabel}. ${detail}`}
      accessibilityState={{ checked: isSelected }}
      aria-checked={isSelected}
      onPress={onPress}
      {...pressOnSpace(onPress)}
      className="min-h-[48px] min-w-[48px] flex-row items-center gap-2 rounded-2xl border px-3 py-2"
      style={{
        borderColor: isSelected ? palette.primary : palette.controlBorder,
        backgroundColor: isSelected ? palette.primaryTint : palette.surface,
      }}
    >
      {/* Sem isto, o ícone encolhe quando o rótulo quebra em várias linhas. */}
      <View className="shrink-0">
        <Icon size={20} color={isSelected ? palette.primary : palette.muted} aria-hidden />
      </View>
      <View className="shrink">
        <Text>{label}</Text>
        {detail === undefined ? null : <Text variant="caption">{detail}</Text>}
      </View>
    </Pressable>
  );
}
