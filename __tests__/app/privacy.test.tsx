import { userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { APP_NAME } from '@/lib/app-info';
import { privacyPolicy } from '@/lib/legal';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser } from '../../test-utils/session';

jest.mock('@/features/auth/signInWithGoogle', () => ({ signInWithGoogle: jest.fn() }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

test('a política abre por link, sem conta, e Voltar leva à entrada', async () => {
  const result = await renderRouter('./app', { initialUrl: '/privacy' });
  await announceUser(null);
  expect(screen.getByRole('header', { name: 'Política de privacidade' })).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);

  await userEvent.press(screen.getByRole('button', { name: 'Voltar' }));
  expect(screen.getByRole('header', { name: APP_NAME })).toBeOnTheScreen();
});

test('a política mostra o responsável e o contato, e acusa quando faltam', () => {
  const textOf = (controller: Parameters<typeof privacyPolicy>[0]) => JSON.stringify(privacyPolicy(controller));
  expect(textOf({ name: 'Responsável', contact: 'contato@example.com' })).not.toContain('a informar');
  expect(textOf({ name: '', contact: '' })).toContain('[nome a informar]');
  expect(textOf({ name: '', contact: '' })).toContain('[contato a informar]');
});
