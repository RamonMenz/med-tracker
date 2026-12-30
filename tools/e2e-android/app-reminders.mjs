// Confere, com o app de verdade, se os lembretes acompanham os remédios e os registros (RF-31 e RF-34). Uso: ver README.md.
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, afterEach, before, test } from 'node:test';

import {
  advanceTo, alarms, capture, closeApp, HOUR, installApp, local, localAlarms, MINUTE, PACKAGE, prepareClock, saveLog, SCHEME, setClock, setZone, tray,
  trayTexts, waitUntil,
} from './alarms.mjs';
import {
  adb, KEYCODE_BACK, mark, pick, pixelsPerDp, press, quote, readBytes, readScreen, report, scrollDown, setAirplaneMode, shell, shows, sleep, tap, until,
} from './device.mjs';

const APK = process.env.E2E_APK;
const DATABASE = 'http://127.0.0.1:8080/v1/projects/demo-med-tracker/databases/(default)/documents';
const HOME = /^(domingo|segunda|terça|quarta|quinta|sexta|sábado), \d\d\/\d\d\/\d{4}$/;
const CONSENT = 'Autorizo o uso dos meus dados de remédios, horários e doses para registro e lembretes.';
const DAY = 24 * HOUR;

/** Numa tarefa nova: a que começou por um link reabriria nele. */
const openApp = () => shell('am', 'start', '-W', '--activity-clear-task', '-n', `${PACKAGE}/.MainActivity`);
const realTime = () => setClock(Date.now());
/** Dia e horário daqui a tantos minutos, no fuso do aparelho. */
const slotIn = (minutes) => local(Date.now() + minutes * MINUTE).split('T')[1];
const today = () => local(Date.now()).split('T')[0];
/** O que toca hoje. */
const todayAlarms = () => localAlarms().filter((moment) => moment.startsWith(today())).map((moment) => moment.slice(11));

const text = (value) => ({ stringValue: value });
const none = { nullValue: null };
const timestamp = (millis) => ({ timestampValue: new Date(millis).toISOString() });
let uid = '';
async function saveOnServer(document, fields) {
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const response = await fetch(`${DATABASE}/users/${uid}/${document}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
  assert.ok(response.ok, `${document} não foi gravado: ${response.status}`);
}
const seedMedication = (id) =>
  saveOnServer(`medications/${id}`, {
    name: text(`Remedio${id}`), note: none, status: text('active'), createdAt: timestamp(Date.now() - DAY), updatedAt: timestamp(Date.now() - DAY),
  });
let versions = 0;
/** Muda a agenda, como se fosse em outro aparelho. */
async function seedSchedule(id, times, { weekdays = null, endDate = null } = {}) {
  versions += 1;
  await saveOnServer(`schedules/agenda-${String(versions).padStart(3, '0')}`, {
    medicationId: text(id), kind: text('fixed'), doseLabel: text('1comprimido'), times: { arrayValue: { values: times.map(text) } },
    weekdays: weekdays === null ? none : { arrayValue: { values: weekdays.map((day) => ({ integerValue: String(day) })) } },
    intervalHours: none, effectiveFrom: text(`${local(Date.now() - 2 * DAY).split('T')[0]}T00:00`), endDate: endDate === null ? none : text(endDate),
    createdAt: timestamp(Date.now()),
  });
}

/** O botão inteiro à vista: tocar numa beirada só rolaria a tela. */
async function find(label) {
  const isWhole = ({ top, bottom }) => bottom - top >= 40 * pixelsPerDp();
  await until(`o botão ${label}`, (elements) => pick(elements, label).some(isWhole), { act: scrollDown });
}
async function take(id, time) {
  await find(`Tomei, Remedio${id}, ${time}`);
  await tap(`Tomei, Remedio${id}, ${time}`, shows(`Corrigir, Remedio${id}, ${time}`));
}
async function openToday() {
  openApp();
  await until('Hoje', shows(HOME), { timeout: 90_000 });
}

before(async () => {
  await installApp(APK);
  prepareClock();
  realTime();
  // Meio-dia no aparelho: longe da virada do dia, com a hora certa para o servidor.
  const offset = 12 - new Date().getUTCHours();
  setZone(`Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`);
});

afterEach((context) => {
  capture(`fim-${context.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}`);
  shell('cmd', 'statusbar', 'collapse');
});

after(() => {
  setAirplaneMode(false);
  saveLog('logcat-app');
  // O teste seguinte começa sem conta e sem avisos.
  shell('pm', 'clear', PACKAGE);
});

test('entrar e ligar os lembretes', async () => {
  const signIn = 'Entrar com o Google';
  openApp();
  // O primeiro toque usa o login de verdade, que aqui falha (tools/emulators/google.native.ts).
  press(pick(await until('a tela de entrada', shows(signIn), { timeout: 120_000 }), signIn)[0]);
  await until('a mensagem de falha', shows('Não foi possível entrar. Tente de novo.'), {
    // O Android pode cobrir a tela com um aviso próprio sobre os serviços do Google.
    act: (screen) => { if (screen.length > 0 && !shows(signIn)(screen)) shell('input', 'keyevent', KEYCODE_BACK); },
  });
  await tap(signIn, shows(CONSENT));
  await mark(CONSENT);
  await tap('Continuar', shows('Como funciona'));
  await tap('Começar', shows(HOME));
  const response = await fetch(`${DATABASE}/users`, { headers: { Authorization: 'Bearer owner' } });
  uid = (await response.json()).documents[0].name.split('/').at(-1);

  // Com o processo vivo e a tela recriada, o link não chegaria ao app.
  await closeApp();
  const order = encodeURIComponent(JSON.stringify({ id: 'ligar', preferences: { isOn: true, showsMedications: true } }));
  shell('am', 'start', '-W', '--activity-clear-task', '-a', 'android.intent.action.VIEW', '-d', quote(`${SCHEME}:///avisos?order=${order}`), PACKAGE);
  await until('os lembretes ligados', shows(/^Pronto ligar, alarmes exatos: sim/));
  for (const id of ['A', 'B', 'C', 'D']) await seedMedication(id);
  await closeApp();
});

test('RF-34: a dose já registrada não avisa; de duas, só a que falta; sem o registro, volta a avisar', async () => {
  const [alone, shared, erased] = [12, 13, 14].map(slotIn);
  await seedSchedule('A', [shared]);
  await seedSchedule('B', [shared]);
  await seedSchedule('C', [alone]);
  await seedSchedule('D', [erased]);
  await openToday();
  await waitUntil('um alarme por horário', () => todayAlarms().join() === [alone, shared, erased].join());

  await take('C', alone);
  await waitUntil('o horário com tudo registrado saiu', () => todayAlarms().join() === [shared, erased].join());
  await take('A', shared);
  await take('D', erased);
  await waitUntil('só falta um remédio', () => todayAlarms().join() === shared);
  capture('registradas');
  await tap(`Desfazer, RemedioD, ${erased}`, shows(`Tomei, RemedioD, ${erased}`));
  await waitUntil('o registro apagado devolve o aviso', () => todayAlarms().join() === [shared, erased].join());
  // O que mudou por último ainda pode estar sendo agendado.
  await sleep(3000);
  await closeApp();

  for (const when of alarms().slice(0, 2)) await advanceTo(when);
  await waitUntil('os dois tocaram, com o app fechado', () => tray().length === 2);
  const texts = trayTexts();
  report(JSON.stringify([...texts]));
  assert.deepEqual([...texts].sort(), [
    [`daily-${erased}`, 'RemedioD, 1comprimido'],
    [`date-${today()}-${shared}`, 'RemedioB, 1comprimido'],
  ]);
  shell('cmd', 'statusbar', 'expand-notifications');
  await sleep(2000);
  capture('avisos-na-barra');
  shell('cmd', 'statusbar', 'collapse');

  // De volta à hora certa, que o servidor confere.
  realTime();
  await openToday();
  await take('B', shared);
  await waitUntil('registrar pelo app tira o aviso da barra, e só ele', () => tray().join() === `daily-${erased}`);
  await take('D', erased);
  await waitUntil('a barra fica vazia', () => tray().length === 0);
});

test('o aviso aparece com o app aberto; e o Android apagar os alarmes, com uma parada forçada, se resolve ao abrir', async () => {
  const slot = slotIn(8);
  for (const id of ['A', 'B', 'C', 'D']) await seedSchedule(id, id === 'C' ? [slot, '23:00'] : ['23:00']);
  await waitUntil('a mudança feita em outro aparelho chegou, com o app aberto', () => todayAlarms().join() === [slot, '23:00'].join());
  await advanceTo(alarms()[0]);
  await waitUntil('tocou com o app na frente', () => tray().join() === `daily-${slot}`);
  capture('aviso-com-o-app-aberto');
  realTime();

  shell('am', 'force-stop', PACKAGE);
  assert.deepEqual(alarms(), [], 'a parada forçada apaga os alarmes');
  await openToday();
  await waitUntil('os alarmes voltaram', () => todayAlarms().join() === [slot, '23:00'].join());
});

/** Apaga do aparelho a cópia do que o servidor confirmou. Exige o app fechado. */
function eraseCopy() {
  const remote = `/data/data/${PACKAGE}/databases/RKStorage`;
  const file = path.join(tmpdir(), 'RKStorage');
  const parts = [file, `${file}-wal`, `${file}-shm`];
  for (const part of parts) rmSync(part, { force: true });
  for (const name of shell('ls', path.posix.dirname(remote)).split(/\s+/).filter((item) => /^RKStorage(-wal)?$/.test(item))) {
    writeFileSync(path.join(tmpdir(), name), readBytes('cat', path.posix.join(path.posix.dirname(remote), name)));
  }
  const database = new DatabaseSync(file);
  const { changes } = database.prepare("DELETE FROM catalystLocalStorage WHERE key LIKE '%/confirmed/%'").run();
  database.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  database.close();
  const owner = shell('stat', '-c', '%u:%g', remote).trim();
  adb('push', file, remote);
  shell('rm', '-f', `${remote}-wal`, `${remote}-shm`, `${remote}-journal`);
  shell('chown', owner, remote);
  shell('restorecon', remote);
  for (const part of parts) rmSync(part, { force: true });
  assert.ok(changes >= 3, `só ${changes} cópias apagadas`);
}

test('lista que ainda não carregou não apaga avisos: sem internet, com a cópia do aparelho e sem ela', async () => {
  // Longe daqui: nada pode tocar no meio do teste.
  await seedSchedule('C', ['23:00']);
  await waitUntil('só o das 23:00', () => todayAlarms().join() === '23:00');
  await sleep(3000);
  await closeApp();
  const planned = localAlarms();
  setAirplaneMode(true);
  try {
    await openToday();
    await until('os remédios da cópia', shows('RemedioC'), { act: scrollDown });
    await sleep(5000);
    assert.deepEqual(localAlarms(), planned);
    await closeApp();

    eraseCopy();
    await openToday();
    await sleep(10_000);
    capture('sem-copia-e-sem-rede');
    assert.ok(!shows('RemedioC')(readScreen()), 'o app não deveria ter de onde ler os remédios');
    assert.deepEqual(localAlarms(), planned, 'os avisos continuam');
  } finally {
    setAirplaneMode(false);
  }
  await until('a internet voltou', shows('RemedioC'), { timeout: 120_000, act: scrollDown });
  await sleep(3000);
  assert.deepEqual(localAlarms(), planned);
});

test('RF-31: um aviso por horário, com todos os remédios; sem abrir o app por 8 semanas, o contínuo toca e o último com data pede para abrir', async () => {
  const [daily, dated] = [6, 7].map(slotIn);
  const weekday = new Date(`${today()}T12:00Z`).getUTCDay() + 1;
  await seedSchedule('A', [daily]);
  await seedSchedule('B', [daily]);
  // Um dia por semana, com fim daqui a 90 dias: o plano vai até o 60º dia, e o último aviso é o do 57º.
  await seedSchedule('C', [dated], { weekdays: [weekday], endDate: local(Date.now() + 90 * DAY).split('T')[0] });
  await seedSchedule('D', [daily]);
  await waitUntil('um diário e nove com data', () => alarms().length === 10 && todayAlarms().join() === [daily, dated].join());
  await sleep(3000);
  await closeApp();
  const last = alarms().at(-1);
  report(`último aviso com data: ${local(last)}`);
  assert.equal(last - alarms()[1], 56 * DAY);

  await advanceTo(last);
  const lastId = `date-${local(last).split('T')[0]}-${dated}`;
  await waitUntil('o contínuo e o último tocaram, com o app fechado', () => tray().includes(`daily-${daily}`) && tray().includes(lastId));
  const texts = trayTexts();
  const all = 'RemedioA, 1comprimido\nRemedioB, 1comprimido\nRemedioD, 1comprimido';
  assert.equal(texts.get(`daily-${daily}`)?.replaceAll('\r', ''), all);
  assert.equal([...texts.keys()].filter((id) => id.endsWith(daily)).length, 1, 'um aviso só no horário');
  assert.equal(texts.get(lastId)?.replaceAll('\r', ''), 'RemedioC, 1comprimido\nAbra o app para continuar recebendo os lembretes.');
  assert.equal([...texts.values()].filter((value) => value?.includes('Abra o app')).length, 1);
  assert.deepEqual(localAlarms().map((moment) => moment.slice(11)), [daily], 'só o contínuo tem próximo');
  realTime();
});

test('sair da conta tira os avisos da agenda e da barra', async () => {
  assert.ok(tray().length > 0);
  await openToday();
  await waitUntil('a agenda de volta', () => alarms().length >= 9);
  await tap('Ajustes', shows('Sair da conta'));
  await tap('Sair da conta', shows('Entrar com o Google'));
  await waitUntil('nenhum aviso', () => alarms().length === 0 && tray().length === 0);
});
