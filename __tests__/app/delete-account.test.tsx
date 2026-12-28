import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { deleteUser, getIdTokenResult } from 'firebase/auth';

import { eraseStep, markForDeletion, watchDeletionMarker } from '@/features/account-deletion/account-deletion.repo';
import { DELETION_PROGRESS_KEY } from '@/features/account-deletion/deletion-progress.storage';
import { signInWithGoogle } from '@/features/auth/signInWithGoogle';
import { signOut } from '@/features/auth/signOut';
import { ACCEPTED_CONSENT_KEY } from '@/features/privacy/accepted-consent.storage';
import { readAcceptedVersion } from '@/features/privacy/consent.repo';
import { APP_NAME } from '@/lib/app-info';
import { replaceFirestore } from '@/services/firebase';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { announceUser, prepareDeviceOf, tellObservers } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({
  onAuthStateChanged: jest.fn(() => () => undefined),
  deleteUser: jest.fn(),
  getIdTokenResult: jest.fn(),
}));
jest.mock('@/features/auth/signInWithGoogle', () => ({ signInWithGoogle: jest.fn() }));
jest.mock('@/features/auth/signOut', () => ({ signOut: jest.fn() }));
jest.mock('@/features/privacy/consent.repo', () => ({ readAcceptedVersion: jest.fn() }));

const button = (name: string) => screen.getByRole('button', { name });
const header = (name: string) => screen.getByRole('header', { name });
const failure = (code: string) => Object.assign(new Error('texto interno'), { code });
const UNFINISHED = 'A exclusão da conta não terminou';
const OFFLINE = 'Para excluir a conta, é preciso estar conectado à internet. Nada foi apagado.';
const NO_RESPONSE = 'O servidor não respondeu. Verifique a conexão e continue a exclusão.';
const progress = async () => JSON.parse((await AsyncStorage.getItem(DELETION_PROGRESS_KEY)) ?? 'null') as unknown;

const signedInFor = (minutes: number) =>
  jest.mocked(getIdTokenResult).mockResolvedValue({
    issuedAtTime: 'Mon, 28 Dec 2026 12:00:00 GMT',
    authTime: new Date(Date.UTC(2026, 11, 28, 12, -minutes)).toUTCString(),
  } as never);

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signedInFor(1);
  jest.mocked(markForDeletion).mockReset().mockResolvedValue(undefined);
  jest.mocked(eraseStep).mockReset().mockResolvedValue(undefined);
  jest.mocked(watchDeletionMarker).mockReset().mockReturnValue(() => undefined);
  jest.mocked(replaceFirestore).mockReset().mockResolvedValue(undefined);
  jest.mocked(deleteUser).mockReset().mockImplementation(async () => tellObservers(null));
  jest.mocked(signOut).mockReset().mockImplementation(async () => tellObservers(null));
  jest.mocked(signInWithGoogle).mockReset().mockResolvedValue('signedIn');
  jest.mocked(readAcceptedVersion).mockReset().mockResolvedValue(null);
  await prepareDeviceOf('pessoa');
});

async function openAs(uid: string, initialUrl = '/settings') {
  const result = await renderRouter('./app', { initialUrl });
  await announceUser(uid);
  return result;
}

async function confirmDeletion() {
  await userEvent.press(button('Excluir minha conta'));
  await userEvent.press(button('Excluir para sempre'));
}

test('só começa com a confirmação', async () => {
  await openAs('pessoa');
  await userEvent.press(button('Excluir minha conta'));
  expect(screen.getByText(/Não dá para desfazer\.$/)).toBeOnTheScreen();
  await userEvent.press(button('Cancelar'));
  expect(getIdTokenResult).not.toHaveBeenCalled();
  expect(markForDeletion).not.toHaveBeenCalled();
});

test('mostra o que já apagou, apaga na ordem, e no fim diz que a conta foi excluída', async () => {
  const order: string[] = [];
  jest.mocked(markForDeletion).mockImplementation(async () => { order.push('marcador'); });
  let release: () => void = () => undefined;
  jest.mocked(eraseStep).mockImplementation(async (_uid, step) => {
    order.push(step);
    if (step === 'remédios') await new Promise<void>((resolve) => { release = resolve; });
  });
  jest.mocked(replaceFirestore).mockImplementation(async () => { order.push('aparelho'); });
  jest.mocked(deleteUser).mockImplementation(async () => {
    order.push('conta');
    tellObservers(null);
  });

  const result = await openAs('pessoa');
  await confirmDeletion();
  expect(header('Excluindo a conta')).toBeOnTheScreen();
  expect(screen.getByText('Já apagado do servidor: doses e horários.')).toBeOnTheScreen();
  expect(button('Sair da conta')).toBeDisabled();
  expect(auditAccessibility(result)).toEqual([]);
  expect(await progress()).toEqual({ uid: 'pessoa', erased: ['doses', 'horários'] });

  await act(async () => release());
  expect(header(APP_NAME)).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent(/^Conta excluída\./);
  expect(order.slice(0, 7)).toEqual(['marcador', 'doses', 'horários', 'remédios', 'perfil', 'aparelho', 'conta']);
  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
  expect(await progress()).toBeNull();
  expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();
  // No Android, é o que faz a próxima entrada perguntar a conta do Google.
  expect(signOut).toHaveBeenCalledTimes(1);

  // O aviso é da conta anterior.
  await announceUser('outra');
  await announceUser(null);
  expect(screen.queryByRole('alert')).toBeNull();
});

test.each(['auth/network-request-failed', 'timeout'])('sem internet (%s), diz que nada foi apagado', async (code) => {
  jest.mocked(getIdTokenResult).mockRejectedValue(failure(code));
  await openAs('pessoa');
  await confirmDeletion();
  expect(header('Ajustes')).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE);
  expect(markForDeletion).not.toHaveBeenCalled();
  expect(await progress()).toBeNull();
});

test('se o marcador falhar, nada é apagado, e a conta continua em uso', async () => {
  jest.mocked(markForDeletion).mockRejectedValue(failure('unknown'));
  await openAs('pessoa');
  await confirmDeletion();
  expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE);
  expect(eraseStep).not.toHaveBeenCalled();
  expect(await progress()).toBeNull();
});

describe('com a exclusão pela metade', () => {
  const fail = {
    doses: () => jest.mocked(eraseStep).mockRejectedValueOnce(failure('unavailable')),
    perfil: () =>
      jest.mocked(eraseStep).mockImplementation(async (_uid, step) => {
        if (step === 'perfil') throw failure('unavailable');
      }),
    aparelho: () => jest.mocked(replaceFirestore).mockRejectedValueOnce(failure('internal')),
    conta: () => jest.mocked(deleteUser).mockRejectedValueOnce(failure('auth/network-request-failed')),
  };
  const recover = () => {
    jest.mocked(eraseStep).mockReset().mockResolvedValue(undefined);
  };
  const NOTHING_KNOWN = 'Ainda não há confirmação do que foi apagado do servidor.';
  const ALL = 'Já apagado do servidor: doses, horários, remédios e perfil.';
  const GENERIC = 'Não foi possível terminar a exclusão. Tente de novo.';

  it.each([
    ['doses', NOTHING_KNOWN, NO_RESPONSE],
    ['perfil', 'Já apagado do servidor: doses, horários e remédios.', NO_RESPONSE],
    ['aparelho', ALL, GENERIC],
    ['conta', ALL, NO_RESPONSE],
  ] as const)('falha em %s: diz o que já foi, sobrevive a reabrir e termina ao continuar', async (step, known, message) => {
    fail[step]();
    const first = await openAs('pessoa');
    await confirmDeletion();
    expect(header(UNFINISHED)).toBeOnTheScreen();
    expect(screen.getByText(known)).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(auditAccessibility(first)).toEqual([]);
    const saved = await AsyncStorage.getItem(DELETION_PROGRESS_KEY);
    await first.unmount();
    // Fechar o app não desmonta nada: o que estava guardado continua lá.
    await AsyncStorage.setItem(DELETION_PROGRESS_KEY, saved ?? '');

    recover();
    jest.mocked(eraseStep).mockClear();
    jest.mocked(deleteUser).mockClear();
    await openAs('pessoa', '/');
    expect(header(UNFINISHED)).toBeOnTheScreen();
    expect(screen.getByText(known)).toBeOnTheScreen();
    expect(eraseStep).not.toHaveBeenCalled();

    await userEvent.press(button('Continuar a exclusão'));
    expect(jest.mocked(eraseStep).mock.calls.map(([, name]) => name)).toEqual(['doses', 'horários', 'remédios', 'perfil']);
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Conta excluída\./);
  });

  it('sair não termina a exclusão, e o app diz isso e apaga a cópia do aparelho', async () => {
    fail.doses();
    await openAs('pessoa');
    await confirmDeletion();
    await userEvent.press(button('Sair da conta'));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Você saiu da conta\. Se a exclusão dela não terminou/);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
    expect(await progress()).toBeNull();
  });

  it('a de outra conta não prende esta', async () => {
    await AsyncStorage.setItem(DELETION_PROGRESS_KEY, JSON.stringify({ uid: 'outra', erased: ['doses'] }));
    await openAs('pessoa');
    expect(header('Ajustes')).toBeOnTheScreen();
  });
});

describe('começada em outro aparelho', () => {
  const mark = () => act(async () => jest.mocked(watchDeletionMarker).mock.calls.at(-1)?.[1]());

  it('o marcador do servidor leva à tela da exclusão, antes de pedir a autorização', async () => {
    await AsyncStorage.removeItem(ACCEPTED_CONSENT_KEY);
    await openAs('pessoa', '/');
    expect(header('Sua autorização para guardar os dados')).toBeOnTheScreen();
    await mark();
    expect(header(UNFINISHED)).toBeOnTheScreen();
    expect(screen.getByText('Ainda não há confirmação do que foi apagado do servidor.')).toBeOnTheScreen();
  });

  it('se a conta acaba por lá, a cópia daqui é apagada', async () => {
    await openAs('pessoa', '/');
    await mark();
    await announceUser(null);
    expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
    expect(await AsyncStorage.getItem(ACCEPTED_CONSENT_KEY)).toBeNull();
  });
});

test.each(['auth/user-token-expired', 'auth/invalid-refresh-token'])('conta que não existe mais (%s): sai dela', async (code) => {
  jest.mocked(getIdTokenResult).mockRejectedValue(failure(code));
  await AsyncStorage.setItem(DELETION_PROGRESS_KEY, JSON.stringify({ uid: 'pessoa', erased: ['doses'] }));
  await openAs('pessoa', '/');
  await userEvent.press(button('Continuar a exclusão'));
  expect(screen.getByRole('alert')).toHaveTextContent(/^Você saiu da conta\./);
  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
  expect(await progress()).toBeNull();
});

describe('confirmação de identidade', () => {
  const WHY = 'Por segurança, o Google precisa confirmar que é você antes de excluir a conta.';

  it('quem entrou há mais de 4 minutos confirma antes, com nada apagado', async () => {
    signedInFor(5);
    await openAs('pessoa');
    await confirmDeletion();
    expect(screen.getByRole('alert')).toHaveTextContent(`${WHY} Nada foi apagado ainda.`);
    expect(markForDeletion).not.toHaveBeenCalled();

    signedInFor(0);
    await userEvent.press(button('Confirmar com o Google'));
    expect(signInWithGoogle).toHaveBeenCalledWith({ uid: 'pessoa' });
    expect(screen.getByRole('alert')).toHaveTextContent(/^Conta excluída\./);
  });

  it('se só o fim exigir a confirmação, explica e termina depois dela', async () => {
    jest.mocked(deleteUser).mockRejectedValueOnce(failure('auth/requires-recent-login'));
    await openAs('pessoa');
    await confirmDeletion();
    expect(header(UNFINISHED)).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent(WHY);
    await userEvent.press(button('Confirmar com o Google'));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Conta excluída\./);
  });

  it.each([
    ['cancelled', `${WHY} Nada foi apagado ainda.`],
    ['wrongAccount', 'Essa é outra conta. Escolha a mesma com que você entrou no app.'],
  ] as const)('%s: não apaga nada e deixa tentar de novo', async (result, message) => {
    signedInFor(5);
    jest.mocked(signInWithGoogle).mockResolvedValue(result);
    await openAs('pessoa');
    await confirmDeletion();
    await userEvent.press(button('Confirmar com o Google'));
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(button('Confirmar com o Google')).toBeEnabled();
    expect(markForDeletion).not.toHaveBeenCalled();
  });
});

test('quem não aceita a política também pode excluir a conta', async () => {
  await AsyncStorage.removeItem(ACCEPTED_CONSENT_KEY);
  await openAs('pessoa', '/');
  await confirmDeletion();
  expect(screen.getByRole('alert')).toHaveTextContent(/^Conta excluída\./);
});
