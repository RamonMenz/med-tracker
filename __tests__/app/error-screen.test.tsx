import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { userEvent } from '@testing-library/react-native';
import { onAuthStateChanged } from 'firebase/auth';
import { renderRouter, screen } from 'expo-router/testing-library';

import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { useHistory } from '@/features/doses/useHistory';

import { reopenScreen } from '../../src/components/ui/reopen-screen.web';
import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser, prepareDeviceOf } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/auth/signInWithGoogle', () => ({ signInWithGoogle: jest.fn() }));
jest.mock('@/features/doses/useHistory', () => ({
  useHistory: jest.fn(jest.requireActual('@/features/doses/useHistory').useHistory),
}));

const workingHistory: typeof useHistory = jest.requireActual('@/features/doses/useHistory').useHistory;
const failure = new Error('SENTINELA-CLINICA');
const header = (name: string) => screen.getByRole('header', { name });
const tab = (name: string) => screen.getByRole('tab', { name });
const retry = () => screen.getByRole('button', { name: 'Tentar novamente' });
let consoleError: jest.SpyInstance;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useHistory).mockImplementation(workingHistory);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await prepareDeviceOf('pessoa');
});

test('a tela que falha dá lugar ao aviso, as outras abas seguem, e tentar novamente a monta de novo', async () => {
  jest.mocked(useHistory).mockImplementation(() => {
    throw failure;
  });
  const result = await renderRouter('./app', { initialUrl: '/history' });
  await announceUser('pessoa');

  expect(header('Algo deu errado')).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Não foi possível mostrar esta tela. Essa falha não apaga o que já estava guardado.',
  );
  expect(screen.queryByText(/SENTINELA-CLINICA/)).toBeNull();
  expect(consoleError).toHaveBeenCalledWith('[app.render] Error');
  expect(auditAccessibility(result)).toEqual([]);

  await userEvent.press(tab('Hoje'));
  expect(header('Hoje')).toBeOnTheScreen();
  await userEvent.press(tab('Ajustes'));
  expect(header('Ajustes')).toBeOnTheScreen();
  await userEvent.press(tab('Histórico'));

  jest.mocked(useHistory).mockImplementation(workingHistory);
  await userEvent.press(retry());
  expect(header('Histórico')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('falha fora das abas, nos provedores, também mostra o aviso, sem sessão', async () => {
  jest.mocked(onAuthStateChanged).mockImplementationOnce(() => {
    throw failure;
  });
  const result = await renderRouter('./app');

  expect(header('Algo deu errado')).toBeOnTheScreen();
  expect(screen.queryByText(/SENTINELA-CLINICA/)).toBeNull();
  expect(auditAccessibility(result)).toEqual([]);

  await userEvent.press(retry());
  await announceUser('pessoa');
  expect(header('Hoje')).toBeOnTheScreen();
});

test('toda rota de app/(app) usa esta tela quando falha', () => {
  const folder = join(__dirname, '../../app/(app)');
  const routes = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'),
  );

  expect(routes.length).toBeGreaterThan(0);
  for (const file of routes) expect([file, jest.requireActual(join(folder, file)).ErrorBoundary]).toEqual([file, ErrorScreen]);
});

test('na Web, tentar novamente recarrega a página em vez de remontar a tela', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'location');
  const reload = jest.fn();
  const remount = jest.fn(async () => undefined);
  Object.defineProperty(window, 'location', { configurable: true, value: { reload } });

  reopenScreen(remount);

  expect(reload).toHaveBeenCalledTimes(1);
  expect(remount).not.toHaveBeenCalled();
  if (original) Object.defineProperty(window, 'location', original);
  else Reflect.deleteProperty(window, 'location');
});
