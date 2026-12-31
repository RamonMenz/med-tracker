import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { Settings } from 'luxon';

import { KNOWN_TIME_ZONE_KEY } from '@/features/clock/known-time-zone.storage';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { version } from '../../test-utils/schedules';
import { answer, button, doses, LIST, listOf, medication, moveClock, open, startDay } from '../../test-utils/today';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

const NOTICE = 'O fuso horário deste aparelho mudou.';
const WHERE_TO_ASK = /^Os horários dos seus remédios seguem a hora que ele mostra agora\. .* fale com o médico ou o farmacêutico\.$/;
const known = () => AsyncStorage.getItem(KNOWN_TIME_ZONE_KEY);
const knows = (zone: string) => AsyncStorage.setItem(KNOWN_TIME_ZONE_KEY, zone);
const settle = () => act(async () => undefined);
const moveClockTo = (instant: string) => {
  const date = new Date(instant);
  return moveClock(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes());
};
const travelTo = async (zone: string) => {
  Settings.defaultZone = zone;
  await moveClock(2026, 11, 28, 10, 1);
};

beforeEach(async () => {
  await startDay();
  Settings.defaultZone = 'America/Sao_Paulo';
});
afterEach(() => {
  Settings.defaultZone = 'system';
  jest.useRealTimers();
});

it('na primeira vez, só guarda o fuso; numa viagem com o app aberto, avisa uma vez, até "Entendi"', async () => {
  const result = await open('/', LIST, doses());
  await settle();
  expect(await known()).toBe('America/Sao_Paulo');
  expect(screen.queryByText(NOTICE)).toBeNull();

  await travelTo('Europe/Lisbon');
  expect(screen.getByText(NOTICE)).toBeOnTheScreen();
  expect(screen.getByText(WHERE_TO_ASK)).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);
  // Só o toque encerra.
  expect(await known()).toBe('America/Sao_Paulo');
  await userEvent.press(button('Entendi'));
  expect(screen.queryByText(NOTICE)).toBeNull();
  expect(await known()).toBe('Europe/Lisbon');

  // A volta é outra mudança.
  await travelTo('America/Sao_Paulo');
  expect(screen.getByText(NOTICE)).toBeOnTheScreen();
});

it('avisa também se o fuso mudou com o app fechado, e deixa de avisar se a pessoa voltar antes de responder', async () => {
  await knows('Asia/Tokyo');
  await open('/', LIST, doses());
  await settle();
  expect(screen.getByText(NOTICE)).toBeOnTheScreen();
  await travelTo('Asia/Tokyo');
  expect(screen.queryByText(NOTICE)).toBeNull();
});

it.each([
  ['outro nome para a mesma hora', 'America/Bahia'],
  ['nome que este aparelho não conhece', 'Lugar/Nenhum'],
])('não avisa: %s', async (_, zone) => {
  await knows(zone);
  await open('/', LIST, doses());
  await settle();
  expect(screen.queryByText(NOTICE)).toBeNull();
  expect(await known()).toBe('America/Sao_Paulo');
});

it('horário de verão não é mudança de fuso', async () => {
  Settings.defaultZone = 'America/New_York';
  await knows('America/New_York');
  jest.setSystemTime(new Date('2027-03-14T06:30:00Z'));
  await open('/', LIST, doses());
  await settle();
  await moveClockTo('2027-03-14T07:30:00Z');
  expect(screen.getByText('domingo, 14/03/2027')).toBeOnTheScreen();
  expect(screen.queryByText(NOTICE)).toBeNull();
});

it('sem remédio com horário, não avisa agora nem depois do primeiro cadastro; sem a resposta do servidor, espera', async () => {
  await knows('Asia/Tokyo');
  await open('/', { ...listOf([], []), isConfirmed: false }, doses());
  await settle();
  expect(screen.queryByText(NOTICE)).toBeNull();
  expect(await known()).toBe('Asia/Tokyo');
  await answer(listOf([medication('B', 'Remédio B')], [version({ medicationId: 'B', kind: 'asNeeded', times: [] })]));
  await settle();
  expect(screen.queryByText(NOTICE)).toBeNull();
  expect(await known()).toBe('America/Sao_Paulo');
  await answer(LIST);
  expect(screen.queryByText(NOTICE)).toBeNull();
});

it('se não puder gravar no aparelho, o aviso sai da tela mesmo assim', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await knows('Asia/Tokyo');
  await open('/', LIST, doses());
  await settle();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('cheio'));
  await userEvent.press(button('Entendi'));
  expect(screen.queryByText(NOTICE)).toBeNull();
});

it('se não puder ler do aparelho, não avisa nem troca o que está guardado', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  await knows('Asia/Tokyo');
  const read = jest.mocked(AsyncStorage.getItem);
  const stored = read.getMockImplementation();
  read.mockImplementation(async (key) => {
    if (key === KNOWN_TIME_ZONE_KEY) throw new Error('ilegível');
    return (await stored?.(key)) ?? null;
  });
  try {
    await open('/', LIST, doses());
    await settle();
    expect(screen.queryByText(NOTICE)).toBeNull();
  } finally {
    read.mockImplementation(stored);
  }
  expect(await known()).toBe('Asia/Tokyo');
});
