import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { render, screen } from '@testing-library/react-native';
import { cssInterop, StyleSheet } from 'nativewind';
import { Pressable, Text as RNText, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Field } from '@/components/ui/Field';
import { Option } from '@/components/ui/Option';
import { Text } from '@/components/ui/Text';
import { Toggle } from '@/components/ui/Toggle';

// O Jest não passa pelo Metro: aqui o NativeWind compila as classes como no pacote do Android.
jest.mock('expo/metro-config', () => ({ getDefaultConfig: () => ({ resolver: {} }) }));
jest.mock('@expo/config', () => ({ getConfig: () => ({ exp: { userInterfaceStyle: 'automatic' } }) }));

beforeAll(async () => {
  for (const component of [Pressable, RNText, TextInput, View]) cssInterop(component, { className: 'style' });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { transformer } = require('../../metro.config.js');
  await transformer.getTransformOptions([], { dev: false, platform: 'android' }, async () => []);
  StyleSheet.registerCompiled(
    runInNewContext(readFileSync(join(transformer.cssInterop_outputDirectory, 'android.js'), 'utf8')),
  );
});

test('as medidas em rem valem o mesmo que na Web', async () => {
  await render(<Card testID="card" />);

  expect(screen.getByTestId('card')).toHaveStyle({ padding: 16, borderRadius: 16, rowGap: 12 });
});

test('o que se toca tem pelo menos 48 dp', async () => {
  await render(
    <>
      <Button label="Médio" />
      <Button label="Grande" size="lg" />
      <Toggle label="Lembretes" value onChange={() => undefined} />
      <Field label="Nome" />
      <Option role="checkbox" label="seg" isSelected onPress={() => undefined} />
      <DateTimeField label="Horário" mode="time" value="08:00" onChange={() => undefined} />
    </>,
  );

  expect(screen.getByRole('checkbox', { name: 'seg' })).toHaveStyle({ minHeight: 48, minWidth: 48 });
  expect(screen.getByRole('button', { name: 'Horário, 08:00' })).toHaveStyle({ minHeight: 52 });
  expect(screen.getByRole('button', { name: 'Médio' })).toHaveStyle({ minHeight: 48, minWidth: 48 });
  expect(screen.getByRole('button', { name: 'Grande' })).toHaveStyle({ minHeight: 56, minWidth: 48 });
  expect(screen.getByRole('switch')).toHaveStyle({ minHeight: 48 });
  expect(screen.getByLabelText('Nome')).toHaveStyle({ minHeight: 52, fontSize: 16 });
});

test.each(['body', 'label', 'caption'] as const)('texto %s tem 16 px', async (variant) => {
  await render(<Text variant={variant}>Texto</Text>);

  expect(screen.getByText('Texto')).toHaveStyle({ fontSize: 16 });
});
