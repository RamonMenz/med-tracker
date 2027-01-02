// O app visto pelos testes do emulador: abrir, entrar, e o que há no servidor. Uso: ver README.md.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { adb, becomeRoot, KEYCODE_BACK, pick, press, quote, readBytes, readScreen, report, sdk, shell, shows, sleep, until } from './device.mjs';

const { android, name: APP_NAME, scheme: SCHEME } = JSON.parse(readFileSync('app.json', 'utf8')).expo;
export { APP_NAME, SCHEME };
export const PACKAGE = android.package;
const APK = process.env.E2E_APK;
export const EVIDENCE = process.env.E2E_EVIDENCE ?? 'e2e-android-evidence';
export const capture = (name) => writeFileSync(path.join(EVIDENCE, `${name}.png`), readBytes('screencap', '-p'));
export const closeApp = () => shell('am', 'force-stop', PACKAGE);
export const openApp = () => shell('am', 'start', '-W', '-n', `${PACKAGE}/.MainActivity`);
export const openLink = (link) =>
  shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', quote(link), PACKAGE);
export const setSystemTheme = (theme) => shell('cmd', 'uimode', 'night', theme === 'escuro' ? 'yes' : 'no');

/** Horas que o aparelho está à frente do UTC. */
let zoneOffset = 0;
/** Há doses às 00:00 e às 23:59: perto da meia-noite, o app não pergunta nada, e a que falta já passou. */
function setClockToMidday() {
  zoneOffset = 12 - new Date().getUTCHours();
  // Nestes nomes o sinal é ao contrário.
  const zone = `Etc/GMT${zoneOffset > 0 ? '-' : '+'}${Math.abs(zoneOffset)}`;
  shell('settings', 'put', 'global', 'auto_time_zone', '0');
  shell('cmd', 'alarm', 'set-timezone', zone);
  assert.match(shell('date', '+%H').trim(), /^1[23]$/, `o aparelho deveria estar em ${zone}`);
}

/** O aparelho e o app, antes do primeiro teste. */
export async function prepareDevice() {
  assert.ok(APK, 'defina E2E_APK com o caminho do APK');
  mkdirSync(EVIDENCE, { recursive: true });
  await becomeRoot();
  report(`Android ${shell('getprop', 'ro.build.version.release').trim()}, API ${sdk()}`);
  // O emulador tem teclado físico: sem isto, o da tela não aparece.
  shell('settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1');
  setSystemTheme('claro');
  setClockToMidday();
  adb('install', '-r', APK);
}

export const SIGN_IN = 'Entrar com o Google';
export const CONSENT = 'Autorizo o uso dos meus dados de remédios, horários e doses para registro e lembretes.';
/** A data por extenso, no alto de Hoje: o nome da aba está sempre à vista. */
export const HOME = /^(domingo|segunda|terça|quarta|quinta|sexta|sábado), \d\d\/\d\d\/\d{4}$/;

/** O primeiro toque depois de abrir usa o login de verdade (tools/emulators/google.native.ts), que aqui falha. */
export async function failRealSignIn() {
  const message = 'Não foi possível entrar. Tente de novo.';
  press(pick(readScreen(), SIGN_IN)[0]);
  await until('a mensagem de falha', shows(message), {
    act: (screen) => {
      // O Android pode cobrir a tela com um aviso próprio sobre os serviços que faltam.
      if (screen.length === 0 || shows(SIGN_IN)(screen)) return;
      capture('servicos-do-google');
      report(`aviso do Android: ${screen.flatMap(({ names }) => names).join(' | ')}`);
      shell('input', 'keyevent', KEYCODE_BACK);
    },
  });
}

export const DATABASE = 'http://127.0.0.1:8080/v1/projects/demo-med-tracker/databases/(default)/documents';
export async function countOnServer(collection) {
  const response = await fetch(`${DATABASE}/${collection}`, { headers: { Authorization: 'Bearer owner' } });
  return (await response.json()).documents?.length ?? 0;
}
export async function readUid() {
  const [{ name }] = (await (await fetch(`${DATABASE}/users`, { headers: { Authorization: 'Bearer owner' } })).json()).documents;
  return name.split('/').at(-1);
}

export const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
/** O dia no aparelho. O do UTC vira no meio do teste, e as doses de ontem cairiam em hoje. */
export const dayAgo = (days) => new Date(Date.now() - days * 86_400_000 + zoneOffset * 3_600_000).toISOString().slice(0, 10);
export const text = (value) => ({ stringValue: value });
export const none = { nullValue: null };

/** Grava direto no servidor, como se viesse de outro aparelho. */
export async function saveOnServer(document, fields) {
  const response = await fetch(`${DATABASE}/users/${await readUid()}/${document}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
  });
  assert.ok(response.ok);
}

export const seedMedication = (id, name) =>
  saveOnServer(`medications/${id}`, {
    name: text(name), note: none, status: text('active'), createdAt: { timestampValue: daysAgo(10) }, updatedAt: { timestampValue: daysAgo(10) },
  });

/** Uma versão da agenda que vale desde `start` dias atrás. Sem horários, encerra o uso. */
export const seedSchedule = (id, start, times) =>
  saveOnServer(`schedules/agenda-${id}-${start}`, {
    medicationId: text(id), kind: text(times.length ? 'fixed' : 'stopped'), doseLabel: text('1comprimido'), times: { arrayValue: { values: times.map(text) } },
    weekdays: none, intervalHours: none, effectiveFrom: text(`${dayAgo(start)}T00:00`), endDate: none, createdAt: { timestampValue: daysAgo(start) },
  });

/** Letra no máximo do Android 14 e tela de 360 dp de largura. */
export async function withLargestText(run) {
  try {
    shell('wm', 'size', '720x1520');
    shell('wm', 'density', '320');
    shell('settings', 'put', 'system', 'font_scale', '2.0');
    await sleep(3000);
    await run();
  } finally {
    shell('wm', 'size', 'reset');
    shell('wm', 'density', 'reset');
    shell('settings', 'put', 'system', 'font_scale', '1.0');
  }
}
