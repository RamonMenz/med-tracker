// Confere, com o app de verdade, se os lembretes acompanham os remédios e os registros (RF-31 e RF-34). Uso: ver README.md.
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, afterEach, before, test } from 'node:test';

import {
  advanceTo, alarms, capture, closeApp, HOUR, installApp, local, localAlarms, MINUTE, now, PACKAGE, prepareClock, readAlarms, saveLog, SCHEME, setClock, setZone, tray,
  trayTexts, waitUntil,
} from './alarms.mjs';
import {
  adb, findInSettings, find, isGone, KEYCODE_BACK, mark, pick, pixelsPerDp, press, quote, readBytes, readScreen, report, scrollDown, scrollUp, sdk, setAirplaneMode, shell, shows, sleep, tap, until,
} from './device.mjs';

const APK = process.env.E2E_APK;
const DATABASE = 'http://127.0.0.1:8080/v1/projects/demo-med-tracker/databases/(default)/documents';
const HOME = /^(domingo|segunda|terça|quarta|quinta|sexta|sábado), \d\d\/\d\d\/\d{4}$/;
const CONSENT = 'Autorizo o uso dos meus dados de remédios, horários e doses para registro e lembretes.';
const DAY = 24 * HOUR;
const SETTINGS = 'com.android.settings';
const REMINDERS_ON = 'Lembretes neste celular';
const NAMES = 'Mostrar os remédios na notificação';
// O texto dentro da chave tem o mesmo nome dela, e nunca consta como marcado.
const findSwitch = (screen, label) => pick(screen, label).find(({ isCheckable }) => isCheckable);
const isOn = (label) => (screen) => findSwitch(screen, label)?.isChecked === true;
const isOff = (label) => (screen) => findSwitch(screen, label)?.isChecked === false;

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

async function take(id, time) {
  await find(`Tomei, Remedio${id}, ${time}`);
  await tap(`Tomei, Remedio${id}, ${time}`, shows(`Corrigir, Remedio${id}, ${time}`));
}
async function openToday() {
  openApp();
  await until('Hoje', shows(HOME), { timeout: 90_000 });
}

/** Horas de diferença para o UTC. Nos nomes deste grupo, o sinal é o contrário. */
const zoneAt = (offset) => `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`;
const NOON_OFFSET = 12 - new Date().getUTCHours();

before(async () => {
  await installApp(APK, { hasPermissions: false });
  prepareClock();
  realTime();
  // Meio-dia no aparelho: longe da virada do dia, com a hora certa para o servidor.
  setZone(zoneAt(NOON_OFFSET));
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

test('entrar', async () => {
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

  assert.ok(!shows(INVITE)(readScreen()), 'sem remédio, não há convite');
});

const INVITE = 'Quer receber lembretes?';
const BLOCKED = 'Os lembretes não vão tocar: as notificações deste app estão bloqueadas no celular.';
const LATE = 'Os lembretes podem atrasar: falta permitir alarmes e lembretes no Android.';
const DENY = /^Don.t allow$/i;
const ALLOW = /^Allow$/i;
/** Liga ou desliga a primeira chave da tela do Android, que deve ser a deste app. */
async function switchInSettings(isOn) {
  const theSwitch = (screen) => screen.find(({ isCheckable }) => isCheckable);
  const screen = await until('a chave, na tela deste app', (elements) => theSwitch(elements)?.isChecked === !isOn && shows(/med-tracker/)(elements));
  press(theSwitch(screen));
  await until(`a chave ${isOn ? 'ligada' : 'desligada'}`, (elements) => theSwitch(elements)?.isChecked === isOn);
}
/** A pergunta do Android sobre as notificações. */
const isAsking = (screen) => shows(ALLOW)(screen) && shows(DENY)(screen);

async function refuseTwice() {
  await tap('Ligar lembretes', isAsking);
  capture('permissao-do-android');
  await tap(DENY, shows(BLOCKED));
  capture('bloqueados');
  assert.ok(!shows(INVITE)(readScreen()));

  // Negada de novo, o Android não pergunta mais: o botão passa a abrir as configurações dele.
  await tap('Permitir notificações', isAsking);
  await tap(DENY, (screen) => shows(BLOCKED)(screen) && !isAsking(screen));
}

test('RF-30 e RF-36: o convite pede a permissão só depois do toque; negada, Hoje diz e leva a ela', async () => {
  for (const id of ['A', 'B', 'C', 'D']) await seedMedication(id);
  await seedSchedule('A', ['23:00']);
  await until('o convite', shows(INVITE));
  await sleep(2000);
  capture('convite');
  assert.ok(!isAsking(readScreen()), 'o Android só pergunta depois do toque');
  assert.deepEqual(readAlarms(), []);

  if (sdk() < 33) {
    // Antes do Android 13, não há o que pedir: eles já vêm permitidos, e só as configurações bloqueiam.
    await tap('Ligar lembretes', isGone(INVITE));
    await waitUntil('o aviso agendado', () => readAlarms().length === 1);
    shell('am', 'start', '-W', '-a', 'android.settings.APP_NOTIFICATION_SETTINGS', '--es', 'android.provider.extra.APP_PACKAGE', PACKAGE);
    await switchInSettings(false);
    await openToday();
    await until('o aviso de bloqueio', shows(BLOCKED));
    capture('bloqueados');
  } else {
    await refuseTwice();
  }
  await tap('Permitir notificações', (screen) => screen.some(({ package: owner }) => owner === SETTINGS));
  await sleep(2000);
  capture('configuracoes-de-notificacoes');
  report(readScreen().flatMap(({ names }) => names).join(' | '));
  await switchInSettings(true);
  await sleep(1500);
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('de volta a Hoje, sem o aviso', (screen) => shows(HOME)(screen) && !shows(BLOCKED)(screen));
});

test('RF-36: sem a permissão de alarmes, eles são inexatos, e Ajustes diz; dada, passam a exatos', async () => {
  if (sdk() < 31) {
    // Antes do Android 12, essa permissão não existe, e nada pode atrasar por falta dela.
    await waitUntil('o aviso agendado, com hora exata', () => readAlarms().length === 1 && readAlarms()[0].isExact);
    await findInSettings(REMINDERS_ON);
    assert.ok(isGone(LATE)(readScreen()));
    return;
  }
  await waitUntil('o aviso agendado, sem hora exata', () => readAlarms().length === 1 && !readAlarms()[0].isExact);
  await tap('Ajustes', shows('Lembretes neste celular'));
  await until('o motivo do atraso', shows(LATE), { act: scrollDown });
  capture('ajustes-podem-atrasar');
  await find('Permitir alarmes');
  await tap('Permitir alarmes', (screen) => screen.some(({ package: owner }) => owner === SETTINGS));
  await sleep(2000);
  capture('configuracoes-de-alarmes');
  await switchInSettings(true);
  await sleep(1500);
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('de volta a Ajustes, sem o aviso', (screen) => shows(REMINDERS_ON)(screen) && !shows(LATE)(screen), { act: scrollUp });
  await waitUntil('agora com hora exata', () => readAlarms().map(({ when, isExact }) => `${local(when).slice(11)} ${isExact}`).join() === '23:00 true');
});

test('RF-35: com os nomes desligados, o aviso diz só a hora; desligados os lembretes, nada fica agendado', async () => {
  const slot = slotIn(5);
  await seedSchedule('A', [slot]);
  await waitUntil('o horário novo', () => todayAlarms().join() === slot);
  await tap(NAMES, isOff(NAMES));
  await sleep(3000);
  await advanceTo(alarms()[0]);
  await waitUntil('tocou', () => tray().join() === `daily-${slot}`);
  assert.deepEqual([...trayTexts().values()], [null]);
  shell('cmd', 'statusbar', 'expand-notifications');
  await sleep(2000);
  capture('aviso-sem-nome');
  assert.ok(shows(`Hora do remédio: ${slot}`)(readScreen()));
  shell('cmd', 'statusbar', 'collapse');
  await sleep(1500);
  realTime();

  await tap(REMINDERS_ON, isOff(REMINDERS_ON));
  await waitUntil('nada na agenda nem na barra', () => alarms().length === 0 && tray().length === 0);
  await tap('Hoje', shows(HOME));
  await sleep(3000);
  assert.ok(isGone(INVITE)(readScreen()), 'o convite não volta');
  await tap('Ajustes', shows(REMINDERS_ON));
  await tap(REMINDERS_ON, isOn(REMINDERS_ON));
  await tap(NAMES, isOn(NAMES));
  await waitUntil('a agenda de volta', () => todayAlarms().length <= 1 && alarms().length === 1);
  await sleep(3000);
  await closeApp();
});

test('RF-34: a dose já registrada não avisa; de duas, só a que falta; sem o registro, volta a avisar', async () => {
  // Longe dos horários dos testes seguintes, que não podem cair numa dose já registrada.
  const [alone, shared, erased] = [20, 21, 22].map(slotIn);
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

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** A tela do horário, com o dia escrito. */
const showsSlot = (day, time) => shows(`${WEEKDAYS[new Date(`${day}T12:00Z`).getUTCDay()]}, ${day.split('-').reverse().join('/')}, ${time}`);
const expandTray = () => shell('cmd', 'statusbar', 'expand-notifications');
async function tapReminder(time) {
  const title = `Hora do remédio: ${time}`;
  expandTray();
  const screen = await until(`o aviso das ${time} na barra`, shows(title), { act: expandTray });
  press(pick(screen, title)[0]);
}
const goHome = async () => {
  shell('input', 'keyevent', '3');
  await sleep(2500);
};
const processId = () => shell(`pidof ${PACKAGE} || true`).trim();

test('RF-32 e META-1: tocar no aviso abre as doses do horário, e mais um toque registra, esteja o app como estiver', async () => {
  const [open, behind, closed, linked, ...recreated] = [4, 5, 6, 7, 8, 9, 10].map(slotIn);
  await seedSchedule('C', ['23:00']);
  for (const id of ['E', 'F', 'G']) await seedMedication(id);
  await seedSchedule('E', [open]);
  await seedSchedule('F', [open]);
  await seedSchedule('G', [behind, closed, linked, ...recreated]);
  await waitUntil('os horários do teste', () => todayAlarms().join() === [open, behind, closed, linked, ...recreated, '23:00'].join());

  /** O aviso toca com o app no estado pedido. Dois toques: no aviso e no botão. */
  async function recordFromReminder(state, time, prepare, button, id) {
    await waitUntil(`o próximo aviso é o das ${time}`, () => todayAlarms()[0] === time);
    // O que mudou por último ainda pode estar sendo agendado.
    await sleep(3000);
    await prepare();
    await advanceTo(alarms()[0]);
    await tapReminder(time);
    const tapped = Date.now();
    await until(`${state}: as doses das ${time}`, showsSlot(today(), time), {
      timeout: 90_000,
      act: (screen) => {
        // Visto no Android 10, logo depois de mudar o tamanho da tela: o toque vale, e o painel fica aberto por cima do app.
        if (Date.now() - tapped < 15_000 || !shows(/^(Manage|Clear all)$/i)(screen)) return;
        report(`${state}: o painel de avisos continuou aberto depois do toque`);
        shell('cmd', 'statusbar', 'collapse');
      },
    });
    capture(`toque-${state}`);
    realTime();
    await tap(button, shows(`Corrigir, Remedio${id}, ${time}`));
    await waitUntil('a barra fica vazia', () => tray().length === 0);
  }
  const takeG = (time) => `Tomei, RemedioG, ${time}`;

  await tap('Remédios', shows('Mudar, RemedioA'));
  await recordFromReminder('aberto', open, async () => {}, `Tomei todos, ${open}`, 'F');
  await tap('Voltar', shows('Mudar, RemedioA'));

  await recordFromReminder('em-segundo-plano', behind, goHome, takeG(behind), 'G');
  await recordFromReminder('encerrado', closed, closeApp, takeG(closed), 'G');

  // Encerrado pelo Android, mas nos recentes, com uma tela que um link abriu.
  await recordFromReminder('encerrado-depois-de-um-link', linked, async () => {
    await closeApp();
    shell('am', 'start', '-W', '--activity-clear-task', '-a', 'android.intent.action.VIEW', '-d', quote(`${SCHEME}:///medications`), PACKAGE);
    await until('a tela do link', shows('Mudar, RemedioA'), { timeout: 90_000 });
    await closeApp();
  }, takeG(linked), 'G');

  // Mudar o tamanho da tela do Android refaz a do app, no mesmo processo.
  const before = processId();
  const density = Math.round(pixelsPerDp() * 160);
  try {
    // Mais de uma vez: o toque e a troca da tela correm ao mesmo tempo.
    for (const [index, time] of recreated.entries()) {
      await recordFromReminder(`tela-recriada-${index + 1}`, time, async () => {
        await goHome();
        shell('wm', 'density', String(density - 40 * ((index % 2) + 1)));
        await sleep(3000);
      }, takeG(time), 'G');
    }
    assert.equal(processId(), before, 'o app continuou no mesmo processo');
  } finally {
    // Quando o Android refez a tela, e em que ordem.
    report(shell('logcat', '-d', '-b', 'events').split('\n').filter((line) => /relaunch|resume_activity|resume_called|destroy/.test(line) && line.includes(PACKAGE)).slice(-20).join('\n# '));
    shell('wm', 'density', 'reset');
  }
});

test('RF-32: tocar no dia seguinte mostra as doses de ontem, com a data', async () => {
  await waitUntil('o próximo é o das 23:00', () => todayAlarms().join() === '23:00');
  await sleep(3000);
  await closeApp();
  const day = today();
  const [night] = alarms();
  await advanceTo(night);
  await waitUntil('tocou', () => tray().join() === 'daily-23:00');
  setClock(night + 9 * HOUR);
  assert.notEqual(local(now()).split('T')[0], day, 'no aparelho, já é o dia seguinte');
  await tapReminder('23:00');
  await until('as doses de ontem', showsSlot(day, '23:00'), { timeout: 90_000 });
  await until('dá para registrar', shows('Tomei, RemedioA, 23:00'));
  capture('toque-aviso-de-ontem');
  await closeApp();
  realTime();
  await openToday();
  assert.deepEqual(tray(), []);
  for (const id of ['E', 'F', 'G']) await seedSchedule(id, ['23:00'], { endDate: local(Date.now() - DAY).split('T')[0] });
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

test('SEG-10 e B-03: mudar de fuso com o app aberto muda a hora da tela e dos avisos, e a explicação aparece uma vez', async () => {
  const MOVED = /^O fuso horário deste aparelho mudou\./;
  await openToday();
  await sleep(3000);
  assert.ok(isGone(MOVED)(readScreen()));
  const before = processId();
  await goHome();
  try {
    setZone(zoneAt(NOON_OFFSET + 1));
    const slot = slotIn(3);
    await seedSchedule('D', [slot]);
    shell('am', 'start', '-W', '-n', `${PACKAGE}/.MainActivity`);
    await until('a explicação', shows(MOVED));
    await sleep(2000);
    capture('mudanca-de-fuso');
    assert.equal(processId(), before, 'o app continuou no mesmo processo');
    await waitUntil('o aviso na hora daqui', () => todayAlarms().includes(slot));
    await tap('Entendi', isGone('Entendi'));
    // A hora do registro também é a daqui.
    await take('D', slot);
    const times = [0, -1, -2].map((minutes) => slotIn(minutes));
    assert.ok(times.some((time) => shows(`Tomada às ${time}`)(readScreen())), `nenhuma dose tomada às ${times.join(' ou ')}`);
    await closeApp();
    await openToday();
    await sleep(3000);
    assert.ok(isGone(MOVED)(readScreen()), 'uma vez só');
    await closeApp();
  } finally {
    setZone(zoneAt(NOON_OFFSET));
  }
  // A volta, com o app fechado.
  await openToday();
  await until('a explicação da volta', shows(MOVED));
  // O app fica aberto: o teste seguinte muda a agenda.
  await tap('Entendi', isGone('Entendi'));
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
  await findInSettings('Sair da conta');
  await tap('Sair da conta', shows('Entrar com o Google'));
  await waitUntil('nenhum aviso', () => alarms().length === 0 && tray().length === 0);
});
