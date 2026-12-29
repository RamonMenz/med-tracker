import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { signOut } from '@/features/auth/signOut';
import { findUnsent } from '@/features/auth/unsent.repo';
import { ONBOARDING_SEEN_KEY } from '@/features/onboarding/onboarding-seen.storage';
import { ACCEPTED_CONSENT_KEY } from '@/features/privacy/accepted-consent.storage';
import { readAcceptedVersion } from '@/features/privacy/consent.repo';
import { APP_NAME } from '@/lib/app-info';
import { PRIVACY_POLICY_VERSION } from '@/lib/legal';
import { replaceFirestore } from '@/services/firebase';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser, prepareDeviceOf, tellObservers } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/auth/signInWithGoogle', () => ({ signInWithGoogle: jest.fn() }));
jest.mock('@/features/auth/signOut', () => ({ signOut: jest.fn() }));
jest.mock('@/features/auth/unsent.repo', () => ({ findUnsent: jest.fn() }));
jest.mock('@/features/privacy/consent.repo', () => ({ readAcceptedVersion: jest.fn() }));

const button = (name: string) => screen.getByRole('button', { name });
const tab = (name: string) => screen.getByRole('tab', { name });
const entrance = { name: APP_NAME };

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(findUnsent).mockReset().mockResolvedValue(null);
  jest.mocked(signOut).mockReset().mockImplementation(async () => tellObservers(null));
  jest.mocked(replaceFirestore).mockReset().mockResolvedValue(undefined);
  jest.mocked(readAcceptedVersion).mockReset().mockResolvedValue(PRIVACY_POLICY_VERSION);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await prepareDeviceOf('pessoa');
});

async function openSettings() {
  const result = await renderRouter('./app', { initialUrl: '/settings' });
  await announceUser('pessoa');
  return result;
}

test('com tudo enviado, sai sem perguntar e apaga os dados da conta neste aparelho', async () => {
  const result = await openSettings();
  expect(auditAccessibility(result)).toEqual([]);
  await userEvent.press(button('Sair da conta'));

  expect(findUnsent).toHaveBeenCalledWith('pessoa');
  expect(screen.getByRole('header', entrance)).toBeOnTheScreen();
  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();
  // Não é dado da conta.
  expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).not.toBeNull();
});

test.each([
  [['doses'] as const, /^Ainda não chegaram ao servidor: doses\. Se você sair agora, isso será apagado/],
  [['remédios', 'doses'] as const, /^Ainda não chegaram ao servidor: remédios e doses\./],
  [['remédios', 'horários', 'doses'] as const, /^Ainda não chegaram ao servidor: remédios, horários e doses\./],
  [[] as const, /^Algumas mudanças ainda não chegaram ao servidor\./],
])('não enviado %j: diz o quê, e só sai com a confirmação', async (kinds, message) => {
  jest.mocked(findUnsent).mockResolvedValue([...kinds]);
  const result = await openSettings();
  await userEvent.press(button('Sair da conta'));
  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);

  await userEvent.press(button('Continuar no app'));
  expect(screen.queryByText(message)).toBeNull();
  expect(signOut).not.toHaveBeenCalled();
  expect(replaceFirestore).not.toHaveBeenCalled();

  await userEvent.press(button('Sair da conta'));
  await userEvent.press(button('Sair e perder'));
  expect(screen.getByRole('header', entrance)).toBeOnTheScreen();
  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
});

test('se a saída falhar, avisa e não apaga nada', async () => {
  jest.mocked(signOut).mockRejectedValue(new Error('texto interno'));
  await openSettings();
  await userEvent.press(button('Sair da conta'));
  expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível sair. Tente de novo.');
  expect(replaceFirestore).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toContain('pessoa');
});

test('se a limpeza falhar, a conta sai, e o aparelho ainda sabe de quem são os dados', async () => {
  jest.mocked(replaceFirestore).mockRejectedValueOnce(new Error('texto interno'));
  await openSettings();
  await userEvent.press(button('Sair da conta'));
  expect(screen.getByRole('header', entrance)).toBeOnTheScreen();
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toContain('pessoa');
});

test('ao voltar, a mesma conta confere o aceite no servidor, com outra instância do banco', async () => {
  await openSettings();
  await userEvent.press(button('Sair da conta'));
  let finish: () => void = () => undefined;
  jest.mocked(replaceFirestore).mockClear().mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  await announceUser('pessoa');

  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: false });
  // O aceite de antes não vale enquanto isso.
  expect(screen.getByText('Carregando…')).toBeOnTheScreen();
  await act(async () => finish());
  expect(readAcceptedVersion).toHaveBeenCalledWith('pessoa');
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toContain('pessoa');
});

test('a conta que perde o acesso sem sair não perde os dados do aparelho', async () => {
  await openSettings();
  await announceUser(null);
  expect(replaceFirestore).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toContain('pessoa');
});

test('a barra leva a cada aba, e o leitor de tela diz qual está aberta', async () => {
  await renderRouter('./app');
  await announceUser('pessoa');
  await userEvent.press(tab('Ajustes'));
  expect(screen.getByRole('header', { name: 'Ajustes' })).toBeOnTheScreen();
  expect(tab('Ajustes')).toBeSelected();
  expect(tab('Hoje')).not.toBeSelected();
  for (const name of ['Histórico', 'Remédios', 'Hoje']) {
    await userEvent.press(tab(name));
    expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    expect(tab(name)).toBeSelected();
  }
});
