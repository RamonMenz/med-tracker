import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { colorScheme } from 'nativewind';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { THEME_PREFERENCE_KEY } from '@/features/theme/theme-preference.storage';
import { ThemePreferenceProvider, useThemePreference } from '@/features/theme/ThemePreferenceProvider';
import { useColorScheme } from '@/theme/useColorScheme';

function Probe() {
  const { preference, setPreference } = useThemePreference();
  return (
    <>
      <Text>{`${preference} / ${useColorScheme()}`}</Text>
      <Button label="Escuro" onPress={() => setPreference('dark')} />
    </>
  );
}

const open = () =>
  render(
    <ThemePreferenceProvider>
      <Probe />
    </ThemePreferenceProvider>,
  );

beforeEach(async () => {
  await AsyncStorage.clear();
  await act(() => colorScheme.set('system'));
});

afterEach(() => jest.restoreAllMocks());

test('sem escolha guardada, acompanha o aparelho', async () => {
  await open();

  expect(await screen.findByText('system / light')).toBeOnTheScreen();
});

test('a escolha vale na hora e continua depois de reabrir', async () => {
  const { unmount } = await open();
  await userEvent.press(screen.getByRole('button', { name: 'Escuro' }));
  expect(await screen.findByText('dark / dark')).toBeOnTheScreen();

  await unmount();
  await act(() => colorScheme.set('system'));
  await open();

  expect(await screen.findByText('dark / dark')).toBeOnTheScreen();
});

test('valor desconhecido no aparelho conta como automático', async () => {
  await AsyncStorage.setItem(THEME_PREFERENCE_KEY, 'roxo');
  await open();

  expect(await screen.findByText('system / light')).toBeOnTheScreen();
});

test('uma escolha feita antes de a leitura terminar prevalece', async () => {
  let finishReading: (stored: string) => void = () => undefined;
  jest.spyOn(AsyncStorage, 'getItem').mockReturnValue(new Promise((resolve) => (finishReading = resolve)));
  await open();
  await userEvent.press(screen.getByRole('button', { name: 'Escuro' }));

  await act(async () => finishReading('light'));

  expect(screen.getByText('dark / dark')).toBeOnTheScreen();
});

test('sem conseguir guardar ou ler, o app abre e a escolha vale até fechar', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(new Error('disco'));
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('disco'));
  await open();
  await userEvent.press(screen.getByRole('button', { name: 'Escuro' }));

  expect(await screen.findByText('dark / dark')).toBeOnTheScreen();
});
