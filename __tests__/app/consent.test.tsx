import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import { Text } from '@/components/ui/Text';
import { signOut } from '@/features/auth/signOut';
import { findUnsent } from '@/features/auth/unsent.repo';
import { ONBOARDING_SEEN_KEY } from '@/features/onboarding/onboarding-seen.storage';
import { ACCEPTED_CONSENT_KEY } from '@/features/privacy/accepted-consent.storage';
import { readAcceptedVersion, saveAcceptedVersion } from '@/features/privacy/consent.repo';
import { CONSENT_TEXT, PRIVACY_POLICY_VERSION } from '@/lib/legal';
import { replaceFirestore } from '@/services/firebase';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser, prepareDeviceOf } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));
jest.mock('@/features/auth/signOut', () => ({ signOut: jest.fn(async () => undefined) }));
jest.mock('@/features/auth/unsent.repo', () => ({ findUnsent: jest.fn(async () => null) }));
jest.mock('@/features/privacy/consent.repo', () => ({ readAcceptedVersion: jest.fn(), saveAcceptedVersion: jest.fn() }));

const readVersion = jest.mocked(readAcceptedVersion);
const saveVersion = jest.mocked(saveAcceptedVersion);

const consentTitle = { name: 'Sua autorização para guardar os dados' };
const onboardingTitle = { name: 'Como funciona' };
const home = { name: 'App em construção' };
const button = (name: string) => screen.getByRole('button', { name });
const checkbox = () => screen.getByRole('checkbox', { name: CONSENT_TEXT });
const failure = (code: string) => Object.assign(new Error('texto interno'), { code });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  readVersion.mockReset().mockResolvedValue(null);
  saveVersion.mockReset().mockResolvedValue(undefined);
  jest.mocked(signOut).mockReset().mockResolvedValue(undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

async function openAs(uid: string, initialUrl = '/') {
  const result = await renderRouter('./app', { initialUrl });
  await announceUser(uid);
  return result;
}

describe('antes de autorizar', () => {
  it.each(['/', '/onboarding', '/sign-in', '/remedio/1'])('o endereço %s leva ao pedido de autorização', async (url) => {
    await renderRouter(
      { appDir: './app', overrides: { '(app)/remedio/[id]': () => { throw new Error('a tela não pode abrir'); } } },
      { initialUrl: url },
    );
    await announceUser('pessoa');

    expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
    expect(screen.queryByRole('header', home)).toBeNull();
  });

  it('a caixa começa desmarcada, e sem ela não dá para continuar', async () => {
    const result = await openAs('pessoa');
    expect(auditAccessibility(result)).toEqual([]);
    expect(checkbox()).not.toBeChecked();

    await userEvent.press(button('Continuar'));
    expect(saveVersion).not.toHaveBeenCalled();

    await userEvent.press(checkbox());
    expect(checkbox()).toBeChecked();
    expect(button('Continuar')).toBeEnabled();
  });

  it('não autorizar explica e, confirmado, sai da conta', async () => {
    await openAs('pessoa');
    await userEvent.press(button('Não autorizo'));
    await userEvent.press(button('Voltar'));
    expect(signOut).not.toHaveBeenCalled();

    await userEvent.press(button('Não autorizo'));
    await userEvent.press(button('Sair da conta'));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(saveVersion).not.toHaveBeenCalled();
  });

  it('com uma versão nova da política, não autorizar também avisa do que não foi enviado', async () => {
    jest.mocked(findUnsent).mockResolvedValueOnce(['doses']);
    await openAs('pessoa');
    await userEvent.press(button('Não autorizo'));
    await userEvent.press(button('Sair da conta'));
    expect(screen.getByText(/Ainda não chegaram ao servidor: doses\./)).toBeOnTheScreen();
    expect(signOut).not.toHaveBeenCalled();
    await userEvent.press(button('Sair e perder'));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('se a saída falhar, avisa', async () => {
    jest.mocked(signOut).mockRejectedValue(new Error('texto interno'));
    await openAs('pessoa');
    await userEvent.press(button('Não autorizo'));
    await userEvent.press(button('Sair da conta'));
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível sair. Tente de novo.');
  });

  it('a política pode ser lida, e Voltar devolve à autorização', async () => {
    await openAs('pessoa');
    await userEvent.press(button('Ler a política de privacidade'));
    expect(screen.getByRole('header', { name: 'Política de privacidade' })).toBeOnTheScreen();
    await userEvent.press(button('Voltar'));
    expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
  });
});

describe('ao autorizar', () => {
  async function accept() {
    await userEvent.press(checkbox());
    await userEvent.press(button('Continuar'));
  }

  it('espera o servidor, mostra a apresentação uma vez e abre o app', async () => {
    let confirm: () => void = () => undefined;
    saveVersion.mockReturnValue(new Promise((resolve) => { confirm = resolve; }));
    const result = await openAs('pessoa');
    await accept();
    expect(saveVersion).toHaveBeenCalledWith('pessoa', PRIVACY_POLICY_VERSION);
    expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
    expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();
    expect(button('Continuar')).toBeDisabled();
    expect(button('Não autorizo')).toBeDisabled();

    await act(async () => confirm());
    expect(screen.getByRole('header', onboardingTitle)).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);

    await userEvent.press(button('Começar'));
    expect(screen.getByRole('header', home)).toBeOnTheScreen();
    expect(JSON.parse((await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)) ?? '')).toEqual({
      uid: 'pessoa',
      version: PRIVACY_POLICY_VERSION,
    });
    expect(await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)).toBe('true');
  });

  it.each([
    ['timeout', 'O servidor não respondeu. Verifique a conexão e tente de novo.'],
    ['unavailable', 'O servidor não respondeu. Verifique a conexão e tente de novo.'],
    ['permission-denied', 'Não foi possível guardar sua autorização. Tente de novo.'],
  ])('%s: diz o que houve, não abre o app e deixa tentar de novo', async (code, message) => {
    saveVersion.mockRejectedValueOnce(failure(code));
    await openAs('pessoa');
    await accept();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();

    await userEvent.press(button('Continuar'));
    expect(screen.getByRole('header', onboardingTitle)).toBeOnTheScreen();
  });
});

describe('o que já foi autorizado', () => {
  it('confirmado antes neste aparelho: abre sem perguntar ao servidor', async () => {
    await prepareDeviceOf('pessoa');
    await openAs('pessoa');
    expect(screen.getByRole('header', home)).toBeOnTheScreen();
    expect(readVersion).not.toHaveBeenCalled();
    expect(replaceFirestore).not.toHaveBeenCalled();
  });

  it('confirmado em outro aparelho: pergunta uma vez, guarda e segue', async () => {
    readVersion.mockResolvedValue(PRIVACY_POLICY_VERSION);
    await openAs('pessoa');
    expect(screen.getByRole('header', onboardingTitle)).toBeOnTheScreen();
    expect(readVersion).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toContain('pessoa');
  });

  it('por outra conta: não vale para esta, e os dados daquela são apagados antes de perguntar ao servidor', async () => {
    await prepareDeviceOf('outra');
    let finishErasing: () => void = () => undefined;
    jest.mocked(replaceFirestore).mockReturnValueOnce(new Promise((resolve) => { finishErasing = resolve; }));
    await openAs('pessoa');
    expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
    expect(readVersion).not.toHaveBeenCalled();
    await act(async () => finishErasing());
    expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();
    expect(readVersion).toHaveBeenCalledWith('pessoa');
    expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
  });

  it('numa versão anterior: pede de novo', async () => {
    await prepareDeviceOf('pessoa');
    await AsyncStorage.setItem(ACCEPTED_CONSENT_KEY, JSON.stringify({ uid: 'pessoa', version: '2020-01-01' }));
    readVersion.mockResolvedValue('2020-01-01');
    await openAs('pessoa');
    expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
  });

  it.each(['{', '{"uid":1}', 'null'])('cópia ilegível (%s): pergunta ao servidor', async (stored) => {
    await AsyncStorage.setItem(ACCEPTED_CONSENT_KEY, stored);
    await openAs('pessoa');
    expect(readVersion).toHaveBeenCalledWith('pessoa');
  });
});

test('sem resposta do servidor, diz isso e pergunta de novo quando a pessoa pede', async () => {
  readVersion.mockRejectedValueOnce(failure('timeout'));
  const result = await openAs('pessoa');
  expect(screen.getByRole('header', { name: 'O servidor não respondeu' })).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);

  await userEvent.press(button('Tentar de novo'));
  // A conexão que não respondeu não é usada de novo.
  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: false });
  expect(readVersion).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
});

test('a resposta que chega depois da troca de conta é ignorada', async () => {
  let answer: (version: string) => void = () => undefined;
  readVersion.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  await openAs('pessoa');
  await announceUser('outra');
  await act(async () => answer(PRIVACY_POLICY_VERSION));
  expect(screen.getByRole('header', consentTitle)).toBeOnTheScreen();
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();
});

test('ao trocar de conta, a resposta sobre a anterior não vale: pergunta de novo', async () => {
  await openAs('pessoa');
  readVersion.mockResolvedValue(PRIVACY_POLICY_VERSION);
  await announceUser('outra');
  expect(readVersion).toHaveBeenLastCalledWith('outra');
  expect(screen.getByRole('header', onboardingTitle)).toBeOnTheScreen();
});

test.each([ACCEPTED_CONSENT_KEY, ONBOARDING_SEEN_KEY])(
  'espera o aparelho dizer o que sabe (%s), sem piscar outra tela nem perder o destino do link',
  async (key) => {
    await prepareDeviceOf('pessoa');
    const read = jest.mocked(AsyncStorage.getItem).getMockImplementation() ?? (async () => null);
    let release: () => void = () => undefined;
    const released = new Promise<void>((resolve) => { release = resolve; });
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (name) => {
      if (name === key) await released;
      return read(name);
    });
    try {
      const overrides = { '(app)/remedio/[id]': () => <Text>Remédio do link</Text> };
      await renderRouter({ appDir: './app', overrides }, { initialUrl: '/remedio/1' });
      await announceUser('pessoa');
      expect(screen.getByText('Carregando…')).toBeOnTheScreen();
      await act(async () => release());
      expect(screen.getByText('Remédio do link')).toBeOnTheScreen();
    } finally {
      jest.mocked(AsyncStorage.getItem).mockImplementation(read);
    }
  },
);
