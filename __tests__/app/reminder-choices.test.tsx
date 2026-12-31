import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { REMINDERS_NOTICE } from '@/features/onboarding/reminders-notice';
import * as device from '@/features/reminders/device-reminders';
import { allowExactAlarms, allowNotifications, askToNotify, readReminderAccess, type ReminderAccess } from '@/features/reminders/reminder-access';
import { REMINDER_PREFERENCES_KEY, readReminderPreferences, writeReminderPreferences } from '@/features/reminders/reminder-preferences.storage';
import { NOT_MEDICAL_ADVICE } from '@/lib/legal';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { answer, button, doses, LIST, listOf, medication, moveClock, open, startDay, tab } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

const INVITE = 'Quer receber lembretes?';
const BLOCKED = 'Os lembretes não vão tocar: as notificações deste app estão bloqueadas no celular.';
const LATE = 'Os lembretes podem atrasar: falta permitir alarmes e lembretes no Android.';
const toggle = (name: string) => screen.getByRole('switch', { name });
const NAMES = 'Mostrar os remédios na notificação';
const ON = 'Lembretes neste celular';
const sync = jest.mocked(device.syncDeviceReminders);
const body = () => sync.mock.calls.at(-1)?.[0].reminders[0]?.content.body;
const setAccess = (access: Partial<ReminderAccess>) =>
  jest.mocked(readReminderAccess).mockImplementation(async () => ({ isBlocked: false, canBeLate: false, ...access }));
const platform = jest.requireMock<{ HAS_REMINDERS: boolean }>('@/features/reminders/device-reminders');
const press = (name: string) => userEvent.press(button(name));

beforeEach(async () => {
  await startDay();
  await AsyncStorage.removeItem(REMINDER_PREFERENCES_KEY);
  setAccess({});
  sync.mockReset().mockResolvedValue(undefined);
  jest.mocked(device.clearDeviceReminders).mockReset().mockResolvedValue(undefined);
  jest.mocked(askToNotify).mockReset().mockResolvedValue(true);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

describe('convite (RF-30)', () => {
  it.each(['/', '/medications'])('em %s, com o primeiro remédio de horário fixo; pede a permissão só depois do toque', async (url) => {
    const result = await open(url, listOf([], []), doses());
    expect(screen.queryByText(INVITE)).toBeNull();
    await answer(listOf([medication('B', 'Remédio B')], [version({ medicationId: 'B', kind: 'asNeeded', times: [] })]));
    expect(screen.queryByText(INVITE)).toBeNull();
    await answer(LIST);
    expect(screen.getByText(INVITE)).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    expect(askToNotify).not.toHaveBeenCalled();
    expect(sync).not.toHaveBeenCalled();

    await press('Ligar lembretes');
    expect(askToNotify).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(INVITE)).toBeNull();
    expect(screen.getByText('Lembretes ligados. Para mudar, abra Ajustes.')).toBeOnTheScreen();
    expect(body()).toBe('Remédio A, 1 comprimido');
    expect(await readReminderPreferences()).toEqual({ isOn: true, showsMedications: true });
  });

  it('a confirmação diz que pode atrasar, e some ao sair da tela', async () => {
    setAccess({ canBeLate: true });
    await open('/', LIST, doses());
    await press('Ligar lembretes');
    const message = 'Lembretes ligados. Eles podem atrasar: em Ajustes, veja como evitar.';
    expect(screen.getByText(message)).toBeOnTheScreen();
    await userEvent.press(tab('Ajustes'));
    await userEvent.press(tab('Hoje'));
    expect(screen.queryByText(message)).toBeNull();
  });

  it('sem os nomes, se a pessoa desligar isso antes de aceitar', async () => {
    await open('/', LIST, doses());
    await userEvent.press(toggle(NAMES));
    expect(screen.getByText(INVITE)).toBeOnTheScreen();
    expect(sync).not.toHaveBeenCalled();
    await press('Ligar lembretes');
    expect(body()).toBeNull();
  });

  it('"Agora não" vale para sempre, e a opção fica em Ajustes', async () => {
    const first = await open('/medications', LIST, doses());
    await press('Agora não');
    expect(screen.queryByText(INVITE)).toBeNull();
    await first.unmount();
    await open('/', LIST, doses());
    expect(screen.queryByText(INVITE)).toBeNull();
    await userEvent.press(tab('Ajustes'));
    expect(toggle(ON)).not.toBeChecked();
    expect(askToNotify).not.toHaveBeenCalled();
  });

  it('permissão negada: não diz que ligou, diz que nada vai tocar', async () => {
    setAccess({ isBlocked: true });
    await open('/medications', LIST, doses());
    await press('Ligar lembretes');
    expect(screen.queryByText(/^Lembretes ligados/)).toBeNull();
    expect(screen.getByText(BLOCKED)).toBeOnTheScreen();
  });

  it('se não conseguir guardar, diz, e o convite continua', async () => {
    await open('/', LIST, doses());
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('cheio'));
    await press('Ligar lembretes');
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível ligar os lembretes. Tente de novo.');
    expect(button('Ligar lembretes')).toBeEnabled();
    expect(sync).not.toHaveBeenCalled();
  });
});

describe('quando os avisos podem falhar (RF-36)', () => {
  beforeEach(() => writeReminderPreferences({ isOn: true, showsMedications: true }));

  it('bloqueados: Hoje diz e leva à permissão; dada, o aviso some e a agenda é refeita', async () => {
    setAccess({ isBlocked: true });
    const result = await open('/', LIST, doses());
    expect(screen.getByText(BLOCKED)).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await press('Permitir notificações');
    expect(allowNotifications).toHaveBeenCalledTimes(1);
    expect(screen.getByText(BLOCKED)).toBeOnTheScreen();

    setAccess({});
    const count = sync.mock.calls.length;
    await moveClock(2026, 11, 28, 10, 1);
    expect(screen.queryByText(BLOCKED)).toBeNull();
    expect(sync.mock.calls.length).toBeGreaterThan(count);
  });

  it('sem a permissão de alarmes: Ajustes diz e leva a ela; dada, o aviso some e a agenda é refeita', async () => {
    setAccess({ canBeLate: true });
    const result = await open('/settings', LIST, doses());
    expect(screen.getByText(LATE)).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await press('Permitir alarmes');
    expect(allowExactAlarms).toHaveBeenCalledTimes(1);

    setAccess({});
    const count = sync.mock.calls.length;
    await moveClock(2026, 11, 28, 10, 1);
    expect(screen.queryByText(LATE)).toBeNull();
    expect(sync.mock.calls.length).toBeGreaterThan(count);
  });

  it('um aviso que o Android não aceitou aparece em Hoje e em Ajustes, e dá para tentar de novo', async () => {
    const message = 'Parte dos lembretes não pôde ser agendada neste celular e não vai tocar.';
    sync.mockRejectedValue(new Error('recusado'));
    await open('/', LIST, doses());
    expect(screen.getByText(message)).toBeOnTheScreen();
    await userEvent.press(tab('Ajustes'));
    expect(screen.getByText(message)).toBeOnTheScreen();
    sync.mockResolvedValue(undefined);
    await press('Tentar de novo');
    expect(screen.queryByText(message)).toBeNull();
  });

  it('a falha de um pedido antigo não aparece se o mais novo deu certo', async () => {
    let fail: (error: Error) => void = () => undefined;
    sync.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject; }));
    await open('/', LIST, doses());
    await answer({ ...LIST });
    expect(sync).toHaveBeenCalledTimes(2);
    await act(async () => fail(new Error('recusado')));
    expect(screen.queryByText(/não pôde ser agendada/)).toBeNull();
  });

  it('não conseguir abrir as configurações vira uma mensagem', async () => {
    setAccess({ canBeLate: true });
    jest.mocked(allowExactAlarms).mockRejectedValueOnce(new Error('sem tela'));
    await open('/settings', LIST, doses());
    await press('Permitir alarmes');
    expect(screen.getByText('Não foi possível abrir as configurações do celular. Abra-as e procure por este app.')).toBeOnTheScreen();
  });
});

describe('Ajustes (RF-35 e RF-50)', () => {
  it('liga, tira os nomes, desliga e diz os limites dos avisos', async () => {
    await open('/settings', LIST, doses());
    expect(screen.getByText(REMINDERS_NOTICE)).toBeOnTheScreen();
    expect(screen.getByText(/^Se você forçar a parada do app/)).toBeOnTheScreen();
    await userEvent.press(toggle(ON));
    expect(toggle(ON)).toBeChecked();
    expect(body()).toBe('Remédio A, 1 comprimido');
    await userEvent.press(toggle(NAMES));
    expect(body()).toBeNull();
    await userEvent.press(toggle(ON));
    expect(toggle(ON)).not.toBeChecked();
    expect(device.clearDeviceReminders).toHaveBeenCalledTimes(1);
    expect(await readReminderPreferences()).toEqual({ isOn: false, showsMedications: false });
  });

  it('desligados com a permissão faltando, não reclama; se um aviso não puder ser tirado, diz', async () => {
    setAccess({ isBlocked: true, canBeLate: true });
    await writeReminderPreferences({ isOn: true, showsMedications: true });
    await open('/settings', LIST, doses());
    jest.mocked(device.clearDeviceReminders).mockRejectedValueOnce(new Error('falhou'));
    await userEvent.press(toggle(ON));
    expect(screen.queryByText(BLOCKED)).toBeNull();
    expect(screen.queryByText(LATE)).toBeNull();
    expect(screen.getByText(/ainda pode tocar\.$/)).toBeOnTheScreen();
    await press('Tentar de novo');
    expect(screen.queryByText(/ainda pode tocar\.$/)).toBeNull();
  });

  it('escolha ilegível: diz, e ligar de novo não mostra os nomes sem a pessoa pedir', async () => {
    await AsyncStorage.setItem(REMINDER_PREFERENCES_KEY, 'ilegível');
    await open('/settings', LIST, doses());
    expect(screen.getByText(/^Não foi possível ler o que você tinha escolhido/)).toBeOnTheScreen();
    await userEvent.press(toggle(ON));
    expect(screen.queryByText(/^Não foi possível ler/)).toBeNull();
    expect(body()).toBeNull();
  });

  it('troca o tema, mostra o limite médico, a política e a apresentação', async () => {
    const result = await open('/settings', LIST, doses());
    expect(auditAccessibility(result)).toEqual([]);
    const theme = (name: string) => screen.getByRole('radio', { name });
    expect(theme('Automático')).toBeChecked();
    await userEvent.press(theme('Escuro'));
    expect(theme('Escuro')).toBeChecked();
    expect(await AsyncStorage.getItem('theme-preference')).toBe('dark');
    expect(screen.getByText(NOT_MEDICAL_ADVICE)).toBeOnTheScreen();

    await press('Rever como funciona');
    expect(screen.getByRole('header', { name: 'Como funciona' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Começar' })).toBeNull();
    expect(auditAccessibility(result)).toEqual([]);
    await press('Voltar');
    await press('Política de privacidade');
    expect(screen.getByRole('header', { name: 'Política de privacidade' })).toBeOnTheScreen();
    await press('Voltar');
    expect(screen.getByRole('header', { name: 'Ajustes' })).toBeOnTheScreen();
  });
});

describe('Web (RF-38)', () => {
  beforeEach(() => {
    platform.HAS_REMINDERS = false;
  });
  afterEach(() => {
    platform.HAS_REMINDERS = true;
  });

  it('explica, sem convite nem controles', async () => {
    await open('/', LIST, doses());
    expect(screen.queryByText(INVITE)).toBeNull();
    await userEvent.press(tab('Ajustes'));
    expect(screen.getByText(REMINDERS_NOTICE)).toBeOnTheScreen();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(readReminderAccess).not.toHaveBeenCalled();
  });

  it('depois de mudar um remédio, diz que o celular só acompanha quando o app for aberto nele', async () => {
    const message = 'No celular, os lembretes só mudam quando você abrir o app nele.';
    await open('/medications', LIST, doses());
    await press('Mudar, Remédio A');
    await press('Cancelar');
    expect(screen.queryByText(message)).toBeNull();
    await press('Mudar, Remédio A');
    await press('Encerrar uso');
    await userEvent.press(screen.getAllByRole('button', { name: 'Encerrar uso' }).at(-1) as never);
    expect(screen.getByText(message)).toBeOnTheScreen();
    await press('Entendi');
    expect(screen.queryByText(message)).toBeNull();
  });
});

test('no Android, mudar um remédio não fala de outro aparelho', async () => {
  await open('/medications', LIST, doses());
  await press('Mudar, Remédio A');
  await press('Encerrar uso');
  await userEvent.press(screen.getAllByRole('button', { name: 'Encerrar uso' }).at(-1) as never);
  expect(screen.queryByText(/quando você abrir o app nele/)).toBeNull();
});
