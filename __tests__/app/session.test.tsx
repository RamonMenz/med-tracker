import { userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { signInWithGoogle } from '@/features/auth/signInWithGoogle';
import { APP_NAME } from '@/lib/app-info';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser, prepareDeviceOf } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/auth/signInWithGoogle', () => ({ signInWithGoogle: jest.fn() }));

const signInButton = () => screen.getByRole('button', { name: 'Entrar com o Google' });
const home = { name: 'App em construção' };

beforeEach(async () => {
  jest.clearAllMocks();
  await prepareDeviceOf('pessoa');
});

test('espera o aparelho dizer se há conta, sem piscar a tela de entrada', async () => {
  const result = await renderRouter('./app');
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  expect(screen.queryByRole('button')).toBeNull();
  expect(auditAccessibility(result)).toEqual([]);

  await announceUser('pessoa');
  expect(screen.getByRole('header', home)).toBeOnTheScreen();
});

test('sem conta, abre na entrada; ao entrar, vai para o app; ao sair, volta', async () => {
  const result = await renderRouter('./app');
  await announceUser(null);
  expect(screen.getByRole('header', { name: APP_NAME })).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);

  await announceUser('pessoa');
  expect(screen.getByRole('header', home)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Entrar com o Google' })).toBeNull();

  await announceUser(null);
  expect(signInButton()).toBeOnTheScreen();
  expect(screen.queryByRole('header', home)).toBeNull();
});

test('com conta, o endereço da entrada leva ao app', async () => {
  await renderRouter('./app', { initialUrl: '/sign-in' });
  await announceUser('pessoa');
  expect(screen.getByRole('header', home)).toBeOnTheScreen();
});

describe('resultado da entrada', () => {
  async function signInWith(result: Awaited<ReturnType<typeof signInWithGoogle>>) {
    jest.mocked(signInWithGoogle).mockResolvedValueOnce(result);
    await userEvent.press(signInButton());
  }

  it.each([
    ['offline', 'Sem conexão com a internet. Verifique a rede e tente de novo.'],
    ['popupBlocked', 'O navegador bloqueou a janela do Google. Permita janelas para este site e tente de novo.'],
    ['failed', 'Não foi possível entrar. Tente de novo.'],
  ] as const)('%s: diz o que houve, e a tentativa seguinte limpa o aviso', async (result, message) => {
    await renderRouter('./app');
    await announceUser(null);
    await signInWith(result);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    await signInWith('cancelled');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(signInButton()).toBeEnabled();
  });

  it('durante a entrada, o aviso anterior some e o botão não aceita outro toque', async () => {
    let finish: (result: 'cancelled') => void = () => undefined;
    await renderRouter('./app');
    await announceUser(null);
    await signInWith('failed');
    jest.mocked(signInWithGoogle).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    await userEvent.press(signInButton());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(signInButton()).toBeDisabled();
    await userEvent.press(signInButton());
    expect(signInWithGoogle).toHaveBeenCalledTimes(2);
    finish('cancelled');
    expect(await screen.findByRole('button', { name: 'Entrar com o Google', disabled: false })).toBeOnTheScreen();
  });
});
