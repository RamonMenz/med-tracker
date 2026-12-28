import { userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser, prepareDeviceOf } from '../../test-utils/session';

jest.mock('@/features/auth/signInWithGoogle', () => ({ signInWithGoogle: jest.fn() }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

test('endereço que não existe leva de volta ao início', async () => {
  await prepareDeviceOf('pessoa');
  const result = await renderRouter('./app', { initialUrl: '/nao-existe' });
  await announceUser('pessoa');
  expect(screen.getByRole('header', { name: 'Página não encontrada' })).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);

  await userEvent.press(screen.getByRole('button', { name: 'Ir para o início' }));

  expect(await screen.findByRole('header', { name: 'App em construção' })).toBeOnTheScreen();
});

test('sem conta, leva à tela de entrada', async () => {
  await renderRouter('./app', { initialUrl: '/nao-existe' });
  await announceUser(null);
  await userEvent.press(screen.getByRole('button', { name: 'Ir para o início' }));

  expect(screen.getByRole('button', { name: 'Entrar com o Google' })).toBeOnTheScreen();
});
