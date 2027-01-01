// Relógio, alarmes e barra de notificações do emulador, para os testes dos lembretes.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { adb, becomeRoot, readBytes, report, sdk, shell, sleep } from './device.mjs';

const { android, name, scheme } = JSON.parse(readFileSync('app.json', 'utf8')).expo;
export const PACKAGE = android.package;
export const SCHEME = scheme;
export const APP_NAME = name;
const EVIDENCE = process.env.E2E_EVIDENCE ?? 'e2e-lembretes-evidence';
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

export const capture = (name) => writeFileSync(path.join(EVIDENCE, `${name}.png`), readBytes('screencap', '-p'));
export const now = () => Number(shell('date', '+%s').trim()) * 1000;
export const local = (millis) => shell('date', '-d', `@${Math.floor(millis / 1000)}`, "'+%Y-%m-%dT%H:%M'").trim();
export const setClock = (millis) => shell('date', `@${Math.floor(millis / 1000)}`);
export const setZone = (zone) => shell('cmd', 'alarm', 'set-timezone', zone);

/** Avisos do app na barra, com o texto de cada um, sem o grupo que o Android cria quando há mais de um. */
export function trayTexts() {
  const records = shell('dumpsys', 'notification', '--noredact').split(/(?=NotificationRecord\()/);
  return new Map(
    records.flatMap((record) => {
      const [title] = record.split('\n');
      const tag = /tag=(\S+)/.exec(title)?.[1];
      if (!title.includes(`pkg=${PACKAGE}`) || !tag || tag === 'null' || tag === 'ranker_group') return [];
      return [[tag, /android\.text=\w+ \(([\s\S]*?)\)\r?\n/.exec(record)?.[1] ?? null]];
    }),
  );
}
/** Os identificadores. */
export const tray = () => [...trayTexts().keys()].sort();

/** Os alarmes que o Android tem de fato, em ordem: o instante de cada um e se é exato. */
export function readAlarms() {
  const found = new Map();
  for (const block of shell('dumpsys', 'alarm').split(/(?=Alarm\{)/)) {
    const [, id, when] = new RegExp(`^Alarm\\{(\\w+) [^}]*(?:origWhen|when) (\\d+) [^}]*${PACKAGE.replaceAll('.', '\\.')}\\}`).exec(block) ?? [];
    if (when && /tag=.*NOTIFICATION_EVENT/.test(block)) found.set(id, { when: Number(when), isExact: /\bwindow=0\b/.test(block) });
  }
  return [...found.values()].sort((a, b) => a.when - b.when);
}
/** Os instantes. */
export function alarms() {
  const all = readAlarms();
  assert.ok(all.every(({ isExact }) => isExact), 'todos os alarmes são exatos');
  return all.map(({ when }) => when);
}
export const localAlarms = () => alarms().map(local);

export async function waitUntil(description, isDone, timeout = 60_000) {
  const start = Date.now();
  while (!isDone()) {
    if (Date.now() - start > timeout) assert.fail(`tempo esgotado: ${description}. Na barra: ${tray().join(', ')}. Alarmes: ${alarms().slice(0, 5).map(local).join(', ')}`);
    await sleep(500);
  }
  report(`ok (${((Date.now() - start) / 1000).toFixed(1)} s): ${description}`);
}

const isRunning = () => shell(`pidof ${PACKAGE} || true`).trim() !== '';
/** Como o Android faz para liberar memória. O `force-stop` apagaria os avisos. */
export async function closeApp() {
  shell('input', 'keyevent', '3');
  await sleep(2500);
  await waitUntil('o app está fechado', () => {
    // De novo a cada vez: o Android não encerra quem ainda está terminando algo.
    shell('am', 'kill', PACKAGE);
    return !isRunning();
  });
}

/** Relógio 3 s antes do instante, para o alarme vencer de verdade. */
export async function advanceTo(when) {
  setClock(when - 3000);
  await sleep(6000);
}

/** Do zero. Sem as permissões, é como numa instalação nova. */
export async function installApp(apk, { hasPermissions = true } = {}) {
  assert.ok(apk, 'defina E2E_APK com o caminho do APK');
  mkdirSync(EVIDENCE, { recursive: true });
  await becomeRoot();
  adb('install', '-r', apk);
  shell('pm', 'clear', PACKAGE);
  // Antes do Android 12 e do 13, elas não existem, e o que pedem já vem permitido.
  if (sdk() >= 31) shell('appops', 'set', PACKAGE, 'SCHEDULE_EXACT_ALARM', hasPermissions ? 'allow' : 'default');
  if (sdk() >= 33 && hasPermissions) shell('pm', 'grant', PACKAGE, 'android.permission.POST_NOTIFICATIONS');
}

/** O relógio e o fuso passam a ser do teste. */
export function prepareClock() {
  shell('settings', 'put', 'global', 'auto_time', '0');
  shell('settings', 'put', 'global', 'auto_time_zone', '0');
}

export function saveLog(name) {
  writeFileSync(path.join(EVIDENCE, `${name}.txt`), adb('logcat', '-d', '-t', '6000'));
  report(shell('logcat', '-d', '-s', 'med-reminders', 'expo-notifications', 'ReactNativeJS:W', 'AndroidRuntime:E').split('\n').slice(-40).join('\n# '));
}
