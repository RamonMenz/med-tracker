import { type CSSProperties, useId } from 'react';
import { View } from 'react-native';

import { weekdayOf } from '@/domain/schedule';
import { formatDay, WEEKDAYS } from '@/lib/calendar';
import { useColorScheme, usePalette } from '@/theme/useColorScheme';

import { Feedback } from './Feedback';
import { Text } from './Text';

export interface DateTimeFieldProps {
  label: string;
  mode: 'time' | 'date';
  /** `HH:mm` ou `AAAA-MM-DD`, na hora do aparelho. `null`: ainda não escolhido. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Primeiro dia que se pode escolher. */
  minimumDay?: string;
  error?: string;
}

/** Horário ou data, no campo do próprio navegador: dá para digitar ou abrir o relógio e o calendário dele. */
export function DateTimeField({ label, mode, value, onChange, minimumDay, error }: DateTimeFieldProps) {
  const palette = usePalette();
  const scheme = useColorScheme();
  const errorId = useId();
  const style: CSSProperties = {
    boxSizing: 'border-box',
    width: '100%',
    // O campo de data do Safari não encolhe sozinho.
    minWidth: 0,
    minHeight: 52,
    padding: '12px 16px',
    borderRadius: 16,
    border: `1px solid ${error === undefined ? palette.controlBorder : palette.notice}`,
    backgroundColor: palette.surface,
    color: palette.text,
    fontFamily: 'inherit',
    fontSize: 16,
    // O navegador desenha o relógio e o calendário no tema do app.
    colorScheme: scheme,
  };

  return (
    <View className="gap-1.5">
      <Text variant="label">{label}</Text>
      <input
        type={mode}
        aria-label={label}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : errorId}
        // Não controlado: o navegador avisa com texto vazio enquanto a pessoa digita, e devolvê-lo apagaria o que ela já escreveu.
        defaultValue={value ?? ''}
        min={mode === 'date' ? minimumDay : undefined}
        max={mode === 'date' ? '9999-12-31' : undefined}
        style={style}
        onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
      />
      {/* O campo segue o idioma do navegador (mês antes do dia, em inglês) e corta a data com o zoom no máximo. */}
      {mode === 'date' && value !== null ? <Text>{`${WEEKDAYS[weekdayOf(value) - 1]?.name}, ${formatDay(value)}`}</Text> : null}
      {error === undefined ? null : <Feedback nativeID={errorId} tone="notice" message={error} />}
    </View>
  );
}
