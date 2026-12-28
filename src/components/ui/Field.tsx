import { useId } from 'react';
import { TextInput, type TextInputProps, View } from 'react-native';

import { usePalette } from '@/theme/useColorScheme';

import { Feedback } from './Feedback';
import { Text } from './Text';
import { invalidField } from './web-semantics';

export interface FieldProps extends Omit<TextInputProps, 'accessibilityLabel'> {
  label: string;
  /** Diz o que falta ou como corrigir. */
  error?: string;
}

export function Field({ label, error, className = '', ...props }: FieldProps) {
  const palette = usePalette();
  const errorId = useId();

  return (
    <View className="gap-1.5">
      <Text variant="label">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        // Com o celular deitado, o Android trocaria o app por um editor em branco, sem o rótulo.
        disableFullscreenUI
        placeholderTextColor={palette.muted}
        className={`min-h-[52px] rounded-2xl border bg-light-surface px-4 py-3 text-[16px] text-light-text dark:bg-dark-surface dark:text-dark-text ${
          error === undefined
            ? 'border-light-controlBorder dark:border-dark-controlBorder'
            : 'border-light-notice dark:border-dark-notice'
        } ${className}`}
        {...(error === undefined ? undefined : invalidField(errorId, error))}
        {...props}
      />
      {error === undefined ? null : <Feedback nativeID={errorId} tone="notice" message={error} />}
    </View>
  );
}
