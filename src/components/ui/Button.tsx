import { type Ref, useState } from 'react';
import { ActivityIndicator, Pressable, type PressableProps, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { usePalette } from '@/theme/useColorScheme';

import type { LucideIcon } from './icons';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

const VARIANT_CLASSNAME: Record<ButtonVariant, string> = {
  primary: 'border-transparent bg-light-primary dark:bg-dark-primary',
  secondary: 'border-light-controlBorder bg-light-surface dark:border-dark-controlBorder dark:bg-dark-surface',
  ghost: 'border-transparent',
  // Só para apagar.
  destructive: 'border-transparent bg-light-danger dark:bg-dark-danger',
};

export interface ButtonProps extends Omit<PressableProps, 'children' | 'disabled' | 'style' | 'onPressIn' | 'onPressOut'> {
  ref?: Ref<View>;
  label: string;
  /** Quando o botão se repete na tela, diz também a que se refere: "Tomei, Remédio A, 08:00". */
  accessibilityLabel?: string;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  /** Decorativo: o rótulo já nomeia a ação. */
  icon?: LucideIcon;
  disabled?: boolean;
  loading?: boolean;
}

export function Button({
  label,
  accessibilityLabel = label,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  disabled = false,
  loading = false,
  className = '',
  ...props
}: ButtonProps) {
  const palette = usePalette();
  const [isPressed, setIsPressed] = useState(false);
  const isDisabled = disabled || loading;
  const enabledColor = {
    primary: palette.primaryFg,
    secondary: palette.text,
    ghost: palette.primary,
    destructive: palette.dangerFg,
  }[variant];
  const color = isDisabled ? palette.disabledFg : enabledColor;

  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      aria-disabled={isDisabled}
      aria-busy={loading}
      disabled={isDisabled}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      className={`min-w-[48px] flex-row items-center justify-center gap-2 rounded-2xl border py-2 ${
        size === 'lg' ? 'min-h-[56px] px-5' : 'min-h-[48px] px-4'
      } ${VARIANT_CLASSNAME[variant]} ${className}`}
      style={
        isDisabled
          ? { backgroundColor: palette.disabledBg, borderColor: 'transparent' }
          : { opacity: isPressed ? tokens.pressedOpacity : 1 }
      }
    >
      {loading ? <ActivityIndicator color={color} /> : null}
      {Icon && !loading ? (
        // Sem isto, o ícone encolhe quando o rótulo quebra em várias linhas.
        <View className="shrink-0">
          <Icon size={20} color={color} aria-hidden />
        </View>
      ) : null}
      <Text variant="label" color={color} className="shrink text-center">
        {label}
      </Text>
    </Pressable>
  );
}
