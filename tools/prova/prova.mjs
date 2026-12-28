// Prova dos lembretes (T-106) no emulador. Adianta o relógio em vez de esperar. Cada passo escreve o que viu.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { adb, pick, press, readBytes, report, scrollDown, shell, sleep, until } from './device.mjs';

const PACKAGE = JSON.parse(readFileSync('app.json', 'utf8')).expo.android.package;
const EVIDENCE = process.env.E2E_EVIDENCE;
const HOUR = 3_600_000;
const capture = (name) => writeFileSync(path.join(EVIDENCE, `${name}.png`), readBytes('screencap', '-p'));

const journal = () => shell(`cat /data/data/${PACKAGE}/files/prova.log 2>/dev/null || true`);
const now = () => Number(shell('date', '+%s').trim()) * 1000;
const local = (millis) => shell('date', '-d', `@${Math.floor(millis / 1000)}`, "'+%d/%m %H:%M:%S %z'").trim();
const inTray = (identifier) =>
  shell('dumpsys', 'notification', '--noredact').split('\n').some((line) => line.includes('NotificationRecord(') && line.includes(PACKAGE) && line.includes(`tag=${identifier}`));

/** Alarmes da biblioteca que o Android tem de fato: instante e se são exatos. */
function alarms() {
  const found = new Map();
  for (const block of shell('dumpsys', 'alarm').split(/(?=Alarm\{)/)) {
    const [, id, when] = new RegExp(`^Alarm\\{(\\w+) [^}]*(?:origWhen|when) (\\d+) [^}]*${PACKAGE.replaceAll('.', '\\.')}\\}`).exec(block) ?? [];
    if (when && /tag=.*NOTIFICATION_EVENT/.test(block)) found.set(id, { when: Number(when), isExact: /\bwindow=0\b/.test(block) });
  }
  return [...found.values()].sort((a, b) => a.when - b.when);
}

async function waitUntil(description, isDone, timeout = 60_000) {
  const start = Date.now();
  while (!isDone()) {
    if (Date.now() - start > timeout) assert.fail(`tempo esgotado: ${description}\n${journal().split('\n').slice(-15).join('\n')}`);
    await sleep(500);
  }
  report(`ok (${((Date.now() - start) / 1000).toFixed(1)} s): ${description}`);
}

const setClock = (millis) => shell('date', `@${Math.floor(millis / 1000)}`);
/** Relógio 3 s antes do instante, para o alarme vencer de verdade. */
const advanceTo = (millis) => setClock(millis - 3000);
const setZone = (zone) => shell('cmd', 'alarm', 'set-timezone', zone);

const isRunning = () => shell(`pidof ${PACKAGE} || true`).trim() !== '';
/** Como o Android faz para liberar memória. O `force-stop` apagaria os avisos. */
async function closeApp() {
  shell('input', 'keyevent', '3');
  await sleep(2500);
  shell('am', 'kill', PACKAGE);
  await waitUntil('o app está fechado', () => !isRunning(), 20_000);
}

async function start(label, done, timeout) {
  shell('am', 'force-stop', PACKAGE);
  shell('am', 'start', '-W', '-n', `${PACKAGE}/.MainActivity`);
  const before = journal().length;
  const button = (screen) => pick(screen, label).find(({ isTouchable }) => isTouchable);
  await until('o app abre', (screen) => pick(screen, 'Prova de lembretes').length > 0, { timeout: 120_000 });
  press(button(await until(`"${label}" à vista`, (screen) => button(screen) !== undefined, { act: scrollDown })));
  await waitUntil(`"${label}" terminou`, () => done.test(journal().slice(before)), timeout);
  await sleep(1000);
}

const NOON = new Date(new Date().toISOString().slice(0, 10)).getTime() + 15 * HOUR;

before(async () => {
  mkdirSync(EVIDENCE, { recursive: true });
  adb('root');
  await sleep(3000);
  adb('wait-for-device');
  adb('install', '-r', process.env.E2E_APK);
  shell('settings', 'put', 'global', 'auto_time', '0');
  shell('settings', 'put', 'global', 'auto_time_zone', '0');
  setZone('Etc/GMT+3');
  setClock(NOON);
  report(`permissão de alarmes numa instalação nova: ${shell('appops', 'get', PACKAGE, 'SCHEDULE_EXACT_ALARM').trim()}`);
  shell('pm', 'grant', PACKAGE, 'android.permission.POST_NOTIFICATIONS');
  shell('appops', 'set', PACKAGE, 'SCHEDULE_EXACT_ALARM', 'allow');
  await sleep(2000);
  // (e) O app abre e prepara o canal sem google-services.json.
  shell('am', 'start', '-W', '-n', `${PACKAGE}/.MainActivity`);
  const button = (screen) => pick(screen, 'Permitir notificações').find(({ isTouchable }) => isTouchable);
  press(button(await until('(e) o app abre sem google-services.json', (screen) => button(screen) !== undefined, { timeout: 120_000 })));
  await until('(e) o canal e a permissão estão prontos', (screen) => pick(screen, 'Notificações permitidas').length > 0);
  capture('abertura');
  report(`receptores de avisos no app: ${[...new Set(shell('dumpsys', 'package', PACKAGE).match(/\S*NotificationsService\b/g) ?? [])].join(', ')}`);
  report(`Firebase no log: ${shell('logcat', '-d').split('\n').filter((line) => /FirebaseApp|FirebaseInit|google_app_id/i.test(line)).map((line) => line.slice(33)).join(' ; ') || 'nada'}`);
});

after(() => {
  report(`diário inteiro:\n${journal().replace(/^/gm, '#   ')}`);
  writeFileSync(path.join(EVIDENCE, 'logcat.txt'), adb('logcat', '-d', '-t', '6000'));
  report(`falhas no Android:\n${shell('logcat', '-d', '-b', 'crash').split('\n').slice(-40).join('\n# ')}`);
});

test('(b) dois avisos adiados ao mesmo tempo, com o app fechado', async () => {
  await start('Começar o teste 1', /teste de adiar preparado/);
  await closeApp();
  const planned = alarms();
  report(`agendados: ${planned.map(({ when, isExact }) => `${local(when)} ${isExact ? 'exato' : 'pode atrasar'}`).join('; ')}`);
  assert.equal(planned.length, 2);
  for (const { when } of planned) {
    advanceTo(when);
    await sleep(6000);
  }
  await waitUntil('os dois avisos tocaram', () => (journal().match(/\| tocou \|/g) ?? []).length === 2);
  shell('cmd', 'statusbar', 'expand-notifications');
  const action = /^Lembrar em 3 min$/i;
  for (const count of [1, 2]) {
    const screen = await until('o botão de adiar aparece', (elements) => pick(elements, action).length > 0);
    if (count === 1) capture('dois-avisos');
    press(pick(screen, action)[0]);
    await waitUntil(`${count} adiado`, () => (journal().match(/\| adiado 3 min \|/g) ?? []).length === count);
    await sleep(1500);
  }
  shell('cmd', 'statusbar', 'collapse');
  const snoozed = alarms();
  report(`adiados: ${snoozed.map(({ when }) => local(when)).join('; ')}; agora ${local(now())}`);
  assert.equal(snoozed.length, 2);
  shell('am', 'kill', PACKAGE);
  advanceTo(snoozed[1].when);
  await waitUntil('os dois adiados tocaram', () => (journal().match(/\| tocou \| snoozed-/g) ?? []).length === 2);
  await sleep(2000);
  shell('cmd', 'statusbar', 'expand-notifications');
  await sleep(2000);
  capture('dois-adiados');
  const shown = [...journal().matchAll(/\| tocou \| (snoozed-\S+)/g)].map(([, identifier]) => identifier);
  assert.deepEqual(shown.map(inTray), [true, true], 'os dois estão na barra');
  shell('cmd', 'statusbar', 'collapse');
});

test('(d) dose já registrada não vira aviso, nem depois de viajar para oeste', async () => {
  const before = journal().length;
  await start('Começar o teste 2', /dose já registrada preparado/);
  await closeApp();
  const count = (text) => journal().slice(before).split(text).length - 1;
  for (const { when } of alarms()) {
    advanceTo(when);
    await sleep(6000);
  }
  await waitUntil('o aviso de controle tocou', () => count('| tocou |') === 1);
  assert.equal(count('| filtrado |'), 2, 'os dois registrados foram filtrados');
  shell('am', 'kill', PACKAGE);
  setZone('Etc/GMT+4');
  await waitUntil('a agenda foi refeita', () => count('agenda refeita (fuso)') === 1);
  const [repeated] = alarms();
  report(`depois da viagem para oeste, o diário volta a: ${local(repeated.when)}; agora ${local(now())}`);
  assert.ok(repeated.when - now() < 2 * HOUR, 'o horário se repete no mesmo dia');
  advanceTo(repeated.when);
  await waitUntil('o repetido foi filtrado', () => count('| filtrado |') === 3);
  setZone('Etc/GMT+3');
  await sleep(3000);
});

test('(a) mudança de fuso com o app fechado', async () => {
  let before = journal().length;
  await start('Começar o teste 3', /teste do fuso preparado/);
  await closeApp();
  const old = alarms();
  assert.equal(old.length, 2);
  assert.equal(isRunning(), false);
  setZone('Etc/GMT+2');
  await waitUntil('a agenda foi refeita', () => journal().slice(before).includes('agenda refeita (fuso)'));
  const moved = alarms();
  report(`para leste, 1 h: ${old.map(({ when }) => local(when)).join('; ')} → ${moved.map(({ when }) => local(when)).join('; ')}`);
  assert.deepEqual(moved.map(({ when }, index) => old[index].when - when), [HOUR, HOUR]);
  assert.ok(moved.every(({ isExact }) => isExact));
  for (const { when } of moved) {
    advanceTo(when);
    await sleep(6000);
  }
  await waitUntil('os dois tocaram na hora nova', () => journal().slice(before).split('| tocou |').length - 1 === 2);

  before = journal().length;
  await start('Começar o teste 3', /teste do fuso preparado/);
  await closeApp();
  setZone('Etc/GMT-2');
  await waitUntil('a agenda foi refeita', () => journal().slice(before).includes('agenda refeita (fuso)'));
  report(`para leste, 4 h: pulados ${journal().slice(before).split('horário pulado').length - 1}; sobram ${alarms().map(({ when }) => local(when)).join('; ')}; agora ${local(now())}`);
  setZone('Etc/GMT+3');
  await sleep(3000);
});

test('(c) 400 avisos e o limite do Android', async () => {
  await start('Agendar 400', /limite: pedidos 400/, 180_000);
  report(`alarmes no Android: ${alarms().length}`);
  assert.equal(alarms().length, 400);
  await closeApp();
  const before = journal().length;
  setZone('Etc/GMT+2');
  await waitUntil('400 avisos refeitos na mudança de fuso', () => journal().slice(before).includes('agenda refeita (fuso)'), 120_000);
  report(`alarmes depois do fuso: ${alarms().length}`);
  assert.equal(alarms().length, 400);
  await start('Agendar 520', /limite: pedidos 520/, 180_000);
  report(`com 520 pedidos, alarmes no Android: ${alarms().length}`);
  capture('limite');
  setZone('Etc/GMT+3');
  await sleep(10_000);
  report(`refazer a agenda acima do limite: ${alarms().length} alarmes`);
});

test('relógio que adianta: diário e com data às 02:30 em Nova York', async () => {
  setZone('America/New_York');
  // Véspera da mudança: na madrugada de 14/03/2027, 02:00 vira 03:00.
  setClock(Date.UTC(2027, 2, 13, 17));
  const before = journal().length;
  await start('Relógio adiantado (só emulador)', /relógio adiantado preparado/);
  await closeApp();
  for (let step = 0; step < 5; step += 1) {
    const pending = alarms();
    report(`agora ${local(now())}; próximos: ${pending.map(({ when }) => local(when)).join('; ')}`);
    if (!pending.length) break;
    const count = () => journal().slice(before).split('| tocou |').length;
    const previous = count();
    advanceTo(pending[0].when);
    await waitUntil('o próximo tocou', () => count() > previous, 30_000);
    await sleep(2000);
  }
});

test('atualizar o app e reiniciar o celular com 400 avisos', async () => {
  setZone('Etc/GMT+3');
  setClock(Date.now());
  await start('Agendar 400', /limite: pedidos 400/, 180_000);
  await closeApp();
  adb('install', '-r', process.env.E2E_APK);
  await waitUntil('a agenda foi refeita depois da atualização', () => journal().includes('agenda refeita (MY_PACKAGE_REPLACED)'));
  report(`alarmes depois da atualização: ${alarms().length}`);
  assert.equal(alarms().length, 400);
  await sleep(5000);
  try {
    shell('svc', 'power', 'reboot');
  } catch {
    report('a conexão caiu com o reinício, como esperado');
  }
  await sleep(10_000);
  adb('wait-for-device');
  const isBooted = () => {
    try {
      return shell('getprop', 'sys.boot_completed').trim() === '1';
    } catch {
      return false; // O adb ainda está voltando.
    }
  };
  await waitUntil('o Android reiniciou', isBooted, 240_000).catch((error) => assert.fail(String(error)));
  adb('root');
  await sleep(4000);
  adb('wait-for-device');
  const before = Date.now();
  while (alarms().length < 400 && Date.now() - before < 150_000) await sleep(3000);
  report(`alarmes ${Math.round((Date.now() - before) / 1000)} s depois de ligar: ${alarms().length}`);
  assert.equal(alarms().length, 400);
  assert.match(journal(), /agenda refeita \(BOOT_COMPLETED\)/);
});
