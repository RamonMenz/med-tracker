import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatDay } from '@/lib/calendar';
import { useColorScheme, usePalette } from '@/theme/useColorScheme';

import { Feedback } from './Feedback';
import { Text } from './Text';
import { applyWindowTheme } from './window-theme';

export interface DateTimeFieldProps {
  label: string;
  mode: 'time' | 'date';
  /** `HH:mm` ou `AAAA-MM-DD`, na hora do aparelho. `null`: ainda não escolhido. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Primeiro dia que se pode escolher. */
  minimumDay?: string;
  /** Último dia que se pode escolher. */
  maximumDay?: string;
  error?: string;
}

const pad = (value: number) => String(value).padStart(2, '0');

// Um dia qualquer para a hora e o meio-dia para a data: a troca do horário de verão não muda o que foi escolhido.
function toDate(mode: DateTimeFieldProps['mode'], value: string): Date {
  const [first = 0, second = 0, third = 0] = value.split(/[-:]/).map(Number);
  return mode === 'time' ? new Date(2026, 0, 15, first, second) : new Date(first, second - 1, third, 12);
}

/** À meia-noite, para o próprio dia poder ser escolhido a qualquer hora. */
const startOf = (day: string) => new Date(toDate('date', day).setHours(0, 0, 0, 0));

const toValue = (mode: DateTimeFieldProps['mode'], date: Date) =>
  mode === 'time'
    ? `${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Horário ou data, no relógio e no calendário do Android. */
export function DateTimeField({ label, mode, value, onChange, minimumDay, maximumDay, error }: DateTimeFieldProps) {
  const palette = usePalette();
  const isDark = useColorScheme() === 'dark';
  const [isOpen, setIsOpen] = useState(false);
  const empty = mode === 'time' ? 'Escolher horário' : 'Escolher dia';
  const shown = value === null ? empty : mode === 'date' ? formatDay(value) : value;

  async function open() {
    // O Android desenha o relógio e o calendário com o tema em que a tela estiver quando eles abrem.
    await applyWindowTheme(isDark);
    setIsOpen(true);
  }

  return (
    <View className="gap-1.5">
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        accessibilityHint={error}
        onPress={() => void open()}
        className="min-h-[52px] justify-center rounded-2xl border bg-light-surface px-4 py-3 dark:bg-dark-surface"
        style={{ borderColor: error === undefined ? palette.controlBorder : palette.notice }}
      >
        <Text color={value === null ? palette.muted : undefined}>{shown}</Text>
      </Pressable>
      {error === undefined ? null : <Feedback tone="notice" message={error} />}
      {isOpen ? (
        <DateTimePicker
          mode={mode}
          // Sem valor, o Android precisa mostrar algum: o de agora. Só vale se a pessoa confirmar.
          value={value === null ? new Date() : toDate(mode, value)}
          minimumDate={minimumDay === undefined ? undefined : startOf(minimumDay)}
          maximumDate={maximumDay === undefined ? undefined : toDate('date', maximumDay)}
          is24Hour
          onValueChange={(_event, date) => {
            setIsOpen(false);
            onChange(toValue(mode, date));
          }}
          onDismiss={() => setIsOpen(false)}
        />
      ) : null}
    </View>
  );
}
