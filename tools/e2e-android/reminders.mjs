// Confere os lembretes com o app fechado, num emulador Android. Adianta o relógio em vez de esperar. Uso: ver README.md.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';

import {
  advanceTo, alarms, APP_NAME, capture, closeApp, HOUR, installApp, local, localAlarms, MINUTE, now, PACKAGE, prepareClock, saveLog, SCHEME, setClock, setZone, tray,
  waitUntil,
} from './alarms.mjs';
import { adb, becomeRoot, pick, press, quote, report, shell, shows, sleep, until } from './device.mjs';

const APK = process.env.E2E_APK;
const SNOOZE = /^Lembrar em 15 min$/i;

let orders = 0;
/** Pede à tela de teste (avisos.tsx) e fecha o app. Sem `reminders` nem `fill`, a agenda fica como está. */
async function order({ reminders, fill, doneSlots = [] }) {
  orders += 1;
  const id = `pedido-${orders}`;
  const link = `${SCHEME}:///avisos?order=${encodeURIComponent(JSON.stringify({ id, reminders, fill, doneSlots }))}`;
  // Numa tarefa nova: com o app encerrado, mas ainda nos recentes, o Android reabriria a tela com o link anterior.
  shell('am', 'start', '-W', '--activity-clear-task', '-a', 'android.intent.action.VIEW', '-d', quote(link), PACKAGE);
  const result = new RegExp(`^(Pronto ${id},|Falhou:)`);
  const screen = await until(`${id} atendido`, (elements) => pick(elements, result).length > 0, { timeout: 180_000 });
  const [answer] = pick(screen, result)[0].names;
  report(answer);
  assert.match(answer, new RegExp(`^Pronto ${id}, alarmes exatos: sim`));
  await closeApp();
}

/** Hoje, no aparelho, ao meio-dia de São Paulo. */
const TODAY = new Date().toISOString().slice(0, 10);
const NOON = Date.parse(`${TODAY}T12:00:00-03:00`);
const TOMORROW = new Date(Date.parse(TODAY) + 24 * HOUR).toISOString().slice(0, 10);
/** Volta ao meio-dia: cada teste começa do mesmo ponto. */
function resetClock() {
  setZone('Etc/GMT+3');
  setClock(NOON);
}

/** Com mais de um aviso, o Android pode recolher o grupo do app e cada aviso dele, sem os botões. Abre um por vez. */
function expandReminder(screen) {
  // A barra às vezes não abre, ou fecha sozinha.
  if (!shows(APP_NAME)(screen) && !shows('Hora do remédio')(screen)) shell('cmd', 'statusbar', 'expand-notifications');
  const titles = [...pick(screen, APP_NAME), ...pick(screen, 'Hora do remédio')];
  const arrow = pick(screen, 'Expand').find((item) => titles.some(({ top, bottom }) => item.top < bottom && item.bottom > top));
  if (arrow) press(arrow);
}

/** Toca em "Lembrar em 15 min" no primeiro aviso da barra que o mostrar. */
async function snooze() {
  const waiting = tray().length;
  const pending = alarms().length;
  shell('cmd', 'statusbar', 'expand-notifications');
  const screen = await until('o botão de adiar aparece', (elements) => pick(elements, SNOOZE).length > 0, { act: expandReminder });
  press(pick(screen, SNOOZE)[0]);
  await waitUntil('o aviso saiu da barra e voltou à agenda', () => tray().length === waiting - 1 && alarms().length === pending + 1, 15_000);
  shell('cmd', 'statusbar', 'collapse');
  assert.equal(isAppInFront(), false, 'adiar não abre o app');
}
const isAppInFront = () => shell('dumpsys', 'activity', 'activities').split('\n').some((line) => /ResumedActivity/.test(line) && line.includes(PACKAGE));

before(async () => {
  await installApp(APK);
  prepareClock();
  const receivers = new Set(shell('dumpsys', 'package', PACKAGE).match(/\S*NotificationsService\b/g) ?? []);
  assert.deepEqual([...receivers], [`${PACKAGE}/expo.modules.medreminders.ReminderNotificationsService`], 'um receptor só');
  resetClock();
});

afterEach((context) => {
  capture(`fim-${context.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}`);
  shell('cmd', 'statusbar', 'collapse');
});

after(() => saveLog('logcat'));

test('adiar: cada horário volta 15 minutos depois, quantas vezes for preciso, sem abrir o app', async () => {
  resetClock();
  await order({ reminders: [{ day: TODAY, slotTime: '12:10' }, { slotTime: '12:12' }] });
  assert.deepEqual(localAlarms(), [`${TODAY}T12:10`, `${TODAY}T12:12`]);
  for (const when of alarms()) await advanceTo(when);
  await waitUntil('os dois tocaram', () => tray().length === 2);
  assert.deepEqual(tray(), ['daily-12:12', `date-${TODAY}-12:10`]);
  capture('dois-avisos');

  await snooze();
  const start = now();
  await snooze();
  assert.deepEqual(tray(), []);
  const snoozed = alarms().filter((when) => when < start + HOUR);
  report(`adiados para ${snoozed.map(local).join(' e ')}; agora ${local(now())}`);
  assert.equal(snoozed.length, 2);
  assert.ok(snoozed.every((when) => Math.abs(when - start - 15 * MINUTE) < MINUTE), '15 minutos depois do toque');

  shell('am', 'kill', PACKAGE);
  await advanceTo(snoozed[1]);
  await waitUntil('os dois adiados voltaram', () => tray().length === 2);
  assert.deepEqual(tray(), [`snoozed-${TODAY}-12:10`, `snoozed-${TODAY}-12:12`]);

  await snooze();
  const [again] = alarms();
  await advanceTo(again);
  await waitUntil('o adiado de novo voltou, com o mesmo nome', () => tray().length === 2);
  assert.deepEqual(tray(), [`snoozed-${TODAY}-12:10`, `snoozed-${TODAY}-12:12`]);
});

test('registrar todas as doses de um horário cala o aviso adiado dele, e só o dele', async () => {
  resetClock();
  await order({ reminders: [{ day: TODAY, slotTime: '12:10' }, { slotTime: '12:12' }] });
  for (const when of alarms()) await advanceTo(when);
  await waitUntil('os dois tocaram', () => tray().length === 2);
  await snooze();
  await snooze();
  await order({ doneSlots: [{ day: TODAY, slotTime: '12:12' }] });
  const [first, second] = alarms();
  await advanceTo(Math.max(first, second));
  await waitUntil('o outro voltou', () => tray().length > 0);
  await sleep(3000);
  assert.deepEqual(tray(), [`snoozed-${TODAY}-12:10`]);
});

test('dose já registrada não vira aviso, nem quando o horário se repete numa viagem para oeste', async () => {
  resetClock();
  const doneSlots = ['12:10', '12:11'].map((slotTime) => ({ day: TODAY, slotTime }));
  await order({ reminders: [{ day: TODAY, slotTime: '12:10' }, { slotTime: '12:11' }, { day: TODAY, slotTime: '12:12' }], doneSlots });
  for (const when of alarms()) await advanceTo(when);
  await waitUntil('o que falta registrar tocou', () => tray().length > 0);
  assert.deepEqual(tray(), [`date-${TODAY}-12:12`]);
  assert.deepEqual(localAlarms(), [`${TOMORROW}T12:11`], 'o diário continua amanhã');

  shell('am', 'kill', PACKAGE);
  setZone('Etc/GMT+4');
  await waitUntil('o diário volta para hoje', () => localAlarms()[0] === `${TODAY}T12:11`);
  await advanceTo(alarms()[0]);
  await waitUntil('o repetido venceu', () => localAlarms()[0] === `${TOMORROW}T12:11`);
  await sleep(2000);
  assert.deepEqual(tray(), [`date-${TODAY}-12:12`]);
});

test('o aviso entregue depois da meia-noite é da dose de ontem, e adiado guarda esse dia', async () => {
  resetClock();
  await order({ reminders: [{ slotTime: '23:50' }, { slotTime: '23:51' }], doneSlots: [{ day: TODAY, slotTime: '23:50' }] });
  // O celular dormia: os dois só chegam à 00:02.
  setClock(NOON + 12 * HOUR + 2 * MINUTE);
  await waitUntil('o que falta registrar tocou', () => tray().length > 0);
  await sleep(3000);
  report(`entregue às ${local(now())}`);
  assert.deepEqual(tray(), ['daily-23:51']);

  await snooze();
  await advanceTo(alarms()[0]);
  await waitUntil('o adiado voltou', () => tray().length > 0);
  assert.deepEqual(tray(), [`snoozed-${TODAY}-23:51`]);
});

test('mudança de fuso com o app fechado: os avisos seguem a hora local, o adiado não muda, e o que o relógio pulou sai', async () => {
  resetClock();
  await order({ reminders: [{ day: TODAY, slotTime: '12:10' }, { day: TODAY, slotTime: '15:00' }, { slotTime: '16:00' }, { day: TOMORROW, slotTime: '08:00' }] });
  await advanceTo(alarms()[0]);
  await waitUntil('o primeiro tocou', () => tray().length === 1);
  await snooze();
  const [snoozed] = alarms();

  shell('am', 'kill', PACKAGE);
  setZone('Etc/GMT+2');
  const eastOnce = [`${TODAY}T15:00`, `${TODAY}T16:00`, `${TOMORROW}T08:00`].join();
  await waitUntil('para leste, uma hora', () => localAlarms().slice(1).join() === eastOnce);
  assert.equal(alarms()[0], snoozed, 'o adiado continua no mesmo instante');

  // 12:11 em São Paulo vira 17:11: 15:00 e 16:00 já passaram.
  setZone('Etc/GMT-2');
  const eastAgain = [`${TOMORROW}T08:00`, `${TOMORROW}T16:00`].join();
  await waitUntil('para leste, mais quatro horas', () => localAlarms().slice(1).join() === eastAgain);
  assert.equal(alarms()[0], snoozed);

  await advanceTo(alarms()[1]);
  await waitUntil('o aviso de amanhã tocou na hora nova', () => tray().includes(`date-${TOMORROW}-08:00`));
});

test('atualizar o app e reiniciar o celular em outro fuso, com 400 avisos', async () => {
  setZone('Etc/GMT+3');
  setClock(Date.now());
  await order({ fill: { total: 400, from: new Date(Date.now() + 48 * HOUR).toISOString().slice(0, 10) } });
  /** Diferença do fuso do aparelho para o UTC. */
  const offset = () => {
    const [, sign, hours, minutes] = /([+-])(\d\d)(\d\d)/.exec(shell('date', '+%z'));
    return Number(`${sign}1`) * (Number(hours) * HOUR + Number(minutes) * MINUTE);
  };
  /** O que o relógio marca em cada aviso. */
  const wallTimes = () => {
    const zone = offset();
    return alarms().map((when) => when + zone).join();
  };
  const old = alarms();
  assert.equal(old.length, 400);
  const planned = wallTimes();

  // Sem avisar o app, que só refaz a agenda por causa da atualização.
  shell('setprop', 'persist.sys.timezone', 'Etc/GMT+2');
  adb('install', '-r', APK);
  await waitUntil('a agenda foi refeita depois da atualização, sem abrir o app', () => wallTimes() === planned);
  assert.equal(old[0] - alarms()[0], HOUR, 'uma hora antes, no fuso novo');

  // O Android 10 religa no fuso que ficou gravado; o emulador do 14, em UTC (visto na T-106).
  const before = offset();
  shell('setprop', 'persist.sys.timezone', 'Etc/GMT+1');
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
  const start = Date.now();
  while (!isBooted()) {
    assert.ok(Date.now() - start < 240_000, 'o Android deveria ter reiniciado');
    await sleep(1000);
  }
  await becomeRoot();
  await waitUntil('a agenda foi refeita depois do reinício, sem abrir o app', () => wallTimes() === planned, 150_000);
  report(`diferença para o UTC: ${before / HOUR} h antes de reiniciar, ${offset() / HOUR} h depois`);
  assert.notEqual(offset(), before, 'o fuso mudou com o celular desligado');
});
