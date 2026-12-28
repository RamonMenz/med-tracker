import { act, render, screen } from '@testing-library/react-native';
import { colorScheme } from 'nativewind';
import { StatusBar } from 'react-native';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { applyNavigationBarTheme } from '@/components/ui/navigation-bar';
import { SystemBars } from '@/components/ui/SystemBars';

const applied = jest.mocked(applyNavigationBarTheme);

beforeEach(() => {
  jest.useFakeTimers();
  applied.mockClear();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await act(() => colorScheme.set('system'));
});

test('as barras do sistema acompanham o tema e são refeitas depois da troca', async () => {
  const setBarStyle = jest.spyOn(StatusBar, 'setBarStyle');
  await render(<SystemBars />);
  expect(applied.mock.calls).toEqual([[false]]);

  await act(() => colorScheme.set('dark'));
  expect(applied).toHaveBeenLastCalledWith(true);

  await act(() => jest.advanceTimersByTime(1000));
  expect(setBarStyle.mock.calls.map(([style]) => style)).toEqual(['dark-content', 'light-content']);
  expect(applied.mock.calls).toEqual([[false], [true], [true]]);
});

test('o diálogo, que é outra janela, também recebe o tema', async () => {
  await act(() => colorScheme.set('dark'));
  await render(
    <ConfirmDialog visible title="Sair?" message="Você sairá da conta." confirmLabel="Sair" onConfirm={() => undefined} onCancel={() => undefined} />,
  );

  await act(() => screen.getByLabelText('Sair?').props.onShow());

  expect(applied.mock.calls).toEqual([[true]]);
});
