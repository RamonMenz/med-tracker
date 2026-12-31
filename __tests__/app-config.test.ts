import { readFileSync } from 'node:fs';

import type { ConfigContext } from 'expo/config';

import appConfig from '../app.config';
import appJson from '../app.json';

const NAMES = [
  'EXPO_PUBLIC_FIREBASE_API_KEY',
  'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_APP_ID',
  'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
];

const context = { config: appJson.expo } as ConfigContext;
const originalEnv = process.env;

function setEnv(values: Record<string, string>) {
  process.env = { ...originalEnv, ...values };
}

const allValues = Object.fromEntries(NAMES.map((name) => [name, `valor-de-${name}`]));

beforeEach(() => setEnv(allValues));

afterAll(() => {
  process.env = originalEnv;
});

test('com todas as variáveis, a configuração leva os valores do ambiente', () => {
  const config = appConfig(context);

  expect(config.name).toBe(appJson.expo.name);
  expect(config.extra).toEqual({
    firebase: {
      apiKey: 'valor-de-EXPO_PUBLIC_FIREBASE_API_KEY',
      authDomain: 'valor-de-EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
      projectId: 'valor-de-EXPO_PUBLIC_FIREBASE_PROJECT_ID',
      appId: 'valor-de-EXPO_PUBLIC_FIREBASE_APP_ID',
    },
    googleWebClientId: 'valor-de-EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
  });
});

test('diz de uma vez todas as variáveis vazias ou em branco, sem mostrar valores', () => {
  setEnv({ ...allValues, EXPO_PUBLIC_FIREBASE_API_KEY: '', EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '  ' });

  expect(() => appConfig(context)).toThrow(
    'Variáveis de ambiente ausentes: EXPO_PUBLIC_FIREBASE_API_KEY, EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID. Copie .env.example para .env.local e preencha.',
  );
});

test('o .env.example lista exatamente as variáveis exigidas, sem valores', () => {
  const lines = readFileSync('.env.example', 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'));

  expect(lines).toEqual(NAMES.map((name) => `${name}=`));
});

test('o backup do Android está desligado', () => {
  expect(appConfig(context).android?.allowBackup).toBe(false);
});

test('o APK de homologação tem nome, link e pacote próprios, e o resto igual', () => {
  const { extra, ...real } = appConfig(context);
  setEnv({ ...allValues, APP_VARIANT: 'teste' });

  expect(appConfig(context)).toEqual({
    ...real,
    extra,
    name: `Teste ${appJson.expo.name}`,
    scheme: 'medtracker-teste',
    android: { ...appJson.expo.android, package: 'com.ramonmenz.medtracker.teste' },
  });
  expect(real.android?.package).toBe('com.ramonmenz.medtracker');
});
