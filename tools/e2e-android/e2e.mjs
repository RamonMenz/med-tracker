// Abre o APK de teste num emulador Android e confere as peças de tela. Uso: ver README.md.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, afterEach, before, test } from 'node:test';

import {
  adb, becomeRoot, displayWidth, isGone, KEYCODE_BACK, keyboardTop, mutedPackets, muteServer, notRespondingReports, pick,
  pixelsPerDp, press, quote, readBytes, readColors, readScreen, report, scrollDown, scrollUp, setAirplaneMode, shell, shows, sleep, tap,
  until,
} from './device.mjs';

const { android, name: APP_NAME, scheme: SCHEME } = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const PACKAGE = android.package;
const APK = process.env.E2E_APK;
const EVIDENCE = process.env.E2E_EVIDENCE ?? 'e2e-android-evidence';
/** `bg` de src/theme/colors.ts. */
const BACKGROUND = { claro: '#F8FAFC', escuro: '#0B1220' };

const capture = (name) => writeFileSync(path.join(EVIDENCE, `${name}.png`), readBytes('screencap', '-p'));
const closeApp = () => shell('am', 'force-stop', PACKAGE);
const openApp = () => shell('am', 'start', '-W', '-n', `${PACKAGE}/.MainActivity`);
const openLink = (link) =>
  shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', quote(link), PACKAGE);
const setSystemTheme = (theme) => shell('cmd', 'uimode', 'night', theme === 'escuro' ? 'yes' : 'no');
const isFromApp = (screen) => screen.some((element) => element.package === PACKAGE && element.names.length > 0);

async function openShowcase() {
  openLink(`${SCHEME}:///mostruario`);
  await until('o mostruário abre', shows('Mostruário'), { timeout: 90_000 });
}

before(async () => {
  assert.ok(APK, 'defina E2E_APK com o caminho do APK');
  mkdirSync(EVIDENCE, { recursive: true });
  // O emulador tem teclado físico: sem isto, o da tela não aparece.
  shell('settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1');
  setSystemTheme('claro');
  adb('install', '-r', APK);
});

afterEach((context) => capture(`fim-${context.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}`));

after(() => {
  writeFileSync(path.join(EVIDENCE, 'logcat.txt'), adb('logcat', '-d', '-t', '5000'));
  report(shell('logcat', '-d', '-s', 'ReactNativeJS:W', 'AndroidRuntime:E').split('\n').slice(-40).join('\n# '));
});

const SIGN_IN = 'Entrar com o Google';
const CONSENT = 'Autorizo o uso dos meus dados de remédios, horários e doses para registro e lembretes.';
const HOME = 'App em construção';

test('sem conta, o app abre na tela de entrada', async () => {
  report(openApp().trim().replaceAll('\n', '; '));
  await until('a tela de entrada aparece', shows(SIGN_IN), { timeout: 120_000 });
  capture('entrada');
});

/** O primeiro toque depois de abrir usa o login de verdade (tools/emulators/google.native.ts), que aqui falha. */
async function failRealSignIn() {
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

test('sem os serviços do Google, entrar vira uma mensagem', failRealSignIn);

test('sem internet, entrar diz que falta conexão; com ela, pede a autorização', async () => {
  setAirplaneMode(true);
  try {
    await tap(SIGN_IN, shows('Sem conexão com a internet. Verifique a rede e tente de novo.'));
    capture('entrada-sem-rede');
  } finally {
    setAirplaneMode(false);
  }
  await tap(SIGN_IN, shows(CONSENT));
  capture('autorizacao');
});

test('sem internet, autorizar diz que o servidor não respondeu; com ela, mostra a apresentação e abre o app', async () => {
  press(pick(readScreen(), CONSENT)[0]);
  setAirplaneMode(true);
  try {
    await tap('Continuar', shows('O servidor não respondeu. Verifique a conexão e tente de novo.'));
  } finally {
    setAirplaneMode(false);
  }
  await tap('Continuar', shows('Como funciona'));
  capture('apresentacao');
  await until('o aviso sobre os lembretes do celular', shows(/tocam neste celular/), { act: scrollDown });
  await tap('Começar', shows(HOME));
});

test('fechado e reaberto, o app continua na conta: com rede, com o servidor mudo e sem rede', async () => {
  await becomeRoot();
  const states = {
    'com rede': () => {},
    'servidor mudo': muteServer,
    // Por último: a rede demora a voltar, e sem ela o servidor mudo não seria testado.
    'sem rede': setAirplaneMode,
  };
  for (const [state, change] of Object.entries(states)) {
    closeApp();
    change(true);
    try {
      const start = Date.now();
      openApp();
      const screen = await until(`${state}: uma das telas`, (elements) => shows(HOME)(elements) || shows(SIGN_IN)(elements));
      const seconds = (Date.now() - start) / 1000;
      report(`${state}: abriu em ${seconds.toFixed(1)} s, contando a leitura da tela`);
      assert.ok(shows(HOME)(screen), `${state}: a conta deveria continuar`);
      if (state === 'servidor mudo') assert.ok(mutedPackets() > 0, 'o app deveria ter procurado o servidor');
      // RNF-03. Sem o limite, o SDK esperaria 60 s.
      assert.ok(seconds <= 10, `${state}: demorou ${seconds.toFixed(1)} s`);
    } finally {
      change(false);
    }
  }
});

test('sair fecha a conta, e ela não volta sozinha; dá para entrar de novo sem reabrir o app', async () => {
  await tap('Ajustes', shows('Sair da conta'));
  capture('ajustes');
  await tap('Sair da conta', shows(SIGN_IN));
  closeApp();
  openApp();
  await until('continua fora da conta', shows(SIGN_IN), { timeout: 30_000 });
  await failRealSignIn();
  await tap(SIGN_IN, shows(HOME));

  // Na mesma abertura: a conta passa a usar outra instância do banco.
  await tap('Ajustes', shows('Sair da conta'));
  await tap('Sair da conta', shows(SIGN_IN));
  await tap(SIGN_IN, shows(HOME));
});

test('endereço malformado não trava o app', async () => {
  // Decodificar isto de uma vez prende a função vulnerável por vários segundos (docs/dependencias.md).
  const malformed = '%ff'.repeat(800);
  const links = {
    consulta: `${SCHEME}:///?x=${malformed}`,
    fragmento: `${SCHEME}:///#${malformed}`,
    caminho: `${SCHEME}:///${malformed}`,
  };
  for (const [part, link] of Object.entries(links)) {
    for (const state of ['fechado', 'aberto']) {
      if (state === 'fechado') closeApp();
      const start = Date.now();
      openLink(link);
      const screen = await until(`${part}, com o app ${state}: a tela aparece`, isFromApp, { timeout: 30_000 });
      report(`${part}, ${state}: ${Date.now() - start} ms, mostra "${screen.flatMap(({ names }) => names).join(' | ')}"`);
      capture(`endereco-${part}-${state}`);
      // Só um app que ainda responde consegue trocar de tela.
      const next = Date.now();
      await openShowcase();
      assert.ok(Date.now() - next < 15_000, `${part}, ${state}: demorou ${Date.now() - next} ms para responder`);
    }
  }
});

test('o que se toca tem pelo menos 48 dp e cabe na tela', async () => {
  closeApp();
  await openShowcase();
  const scale = pixelsPerDp();
  const heights = new Map();
  for (let step = 0; step < 6; step += 1) {
    for (const { names, isTouchable, isField, left, top, right, bottom } of readScreen()) {
      if (!names.length || !(isTouchable || isField)) continue;
      assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
      // Cortado pela borda da tela, o mesmo alvo aparece mais baixo: vale a maior medida.
      const height = (bottom - top) / scale;
      const width = (right - left) / scale;
      heights.set(names[0], { height: Math.max(height, heights.get(names[0])?.height ?? 0), width });
    }
    scrollDown();
    await sleep(800);
  }
  for (const [name, { height, width }] of heights) report(`${name}: ${width.toFixed(1)} × ${height.toFixed(1)} dp`);

  for (const name of ['Tomei', 'Adiar', 'Apagar remédio', 'Lembretes neste aparelho', 'Nome do remédio', 'Quantidade']) {
    assert.ok(heights.has(name), `${name} não foi medido`);
  }
  // Meio dp de folga: o Android arredonda para pixels inteiros.
  const small = [...heights].filter(([, { height, width }]) => Math.min(height, width) < 47.5);
  assert.deepEqual(small, []);
  assert.ok(Math.abs(heights.get('Tomei').height - 56) < 1, 'as medidas são as mesmas da Web');
});

test('o tema troca na hora, sobrevive a reabrir, e o sistema continua legível', async () => {
  const problems = [];
  const check = async (moment, theme) => {
    await sleep(2500);
    capture(`tema-${moment}`);
    // Medidas do emulador do workflow: 1080 × 2400, com os três botões do Android.
    const [page, clock, buttons] = readColors([[4, 600, 30, 1800], [40, 30, 170, 105], [180, 2290, 900, 2385]]);
    report(`${moment}: página ${page.background}; relógio ${clock.contrast.toFixed(1)}:1 sobre ${clock.background}; botões ${buttons.contrast.toFixed(1)}:1 sobre ${buttons.background}`);
    if (page.background !== BACKGROUND[theme]) problems.push(`${moment}: página ${page.background}`);
    if (clock.contrast < 3) problems.push(`${moment}: relógio ilegível`);
    if (buttons.contrast < 3) problems.push(`${moment}: botões do sistema ilegíveis`);
    // Legível não basta: a faixa clara do Android apareceria embaixo da tela escura.
    if (theme === 'escuro' ? buttons.brightness > 0.2 : buttons.brightness < 0.5) problems.push(`${moment}: faixa dos botões ${buttons.background}`);
  };
  const checkDialog = async (moment) => {
    await tap('Apagar remédio', shows('Apagar o Remédio A?'));
    await sleep(1500);
    capture(`tema-${moment}`);
    const [clock, buttons] = readColors([[40, 30, 170, 105], [180, 2290, 900, 2385]]);
    report(`${moment}: relógio ${clock.contrast.toFixed(1)}:1 sobre ${clock.background}; botões ${buttons.contrast.toFixed(1)}:1 sobre ${buttons.background}`);
    if (buttons.contrast < 3) problems.push(`${moment}: botões do sistema ilegíveis`);
    await tap('Cancelar', isGone('Apagar o Remédio A?'));
    await until('o começo do mostruário volta', shows('Tema automático'), { act: scrollUp });
  };
  const choose = async (label) => {
    press(pick(await until(`${label} à vista`, shows(label)), label)[0]);
  };

  closeApp();
  await openShowcase();
  await check('1-automatico-aparelho-claro', 'claro');
  setSystemTheme('escuro');
  await check('2-automatico-aparelho-escuro', 'escuro');
  setSystemTheme('claro');
  await check('3-automatico-aparelho-claro-de-novo', 'claro');
  await choose('Tema escuro');
  await check('4-escolhido-escuro', 'escuro');
  await checkDialog('4-dialogo-escuro');
  closeApp();
  await openShowcase();
  await check('5-escolhido-escuro-reaberto', 'escuro');
  setSystemTheme('escuro');
  await choose('Tema claro');
  await check('6-escolhido-claro-aparelho-escuro', 'claro');
  await checkDialog('6-dialogo-claro');
  await choose('Tema automático');
  await check('7-automatico-de-novo', 'escuro');
  setSystemTheme('claro');
  await check('8-automatico-aparelho-claro', 'claro');

  assert.deepEqual(problems, []);
});

test('o teclado não cobre o campo em uso', async () => {
  closeApp();
  await openShowcase();
  const field = (screen) => pick(screen, 'Nome do remédio').find(({ isField }) => isField);
  await until('o último campo aparece', (screen) => field(screen) !== undefined, { act: scrollDown });
  scrollDown();
  await sleep(1500);
  press(field(readScreen()));
  await until('o teclado abre', () => keyboardTop() !== null);
  await sleep(1500);
  const { top, bottom } = field(await until('o campo continua à vista', (screen) => field(screen)?.isFocused));
  capture('teclado');
  const height = (bottom - top) / pixelsPerDp();
  report(`campo de ${top} a ${bottom} px (${height.toFixed(1)} dp), teclado a partir de ${keyboardTop()} px`);
  assert.ok(bottom <= keyboardTop(), 'o teclado cobre o campo');
  // O Android só informa a parte à vista: um campo cortado aparece mais baixo.
  assert.ok(height >= 51.5, `só ${height.toFixed(1)} dos 52 dp do campo estão à vista`);
  shell('input', 'text', 'RemedioA');
  await until('o texto digitado aparece', (screen) => field(screen)?.names.includes('RemedioA'));
});

test('Voltar fecha o diálogo sem confirmar', async () => {
  closeApp();
  await openShowcase();
  await tap('Apagar remédio', shows('Apagar o Remédio A?'));
  capture('dialogo');
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('o diálogo fecha', isGone('Apagar o Remédio A?'));
  await until('nada foi confirmado, e o app continua aberto', shows('Confirmações: 0'), { act: scrollUp });
});

test('com a letra no máximo e 360 dp de largura, o diálogo pode ser confirmado', async () => {
  try {
    shell('wm', 'size', '720x1520');
    shell('wm', 'density', '320');
    shell('settings', 'put', 'system', 'font_scale', '2.0');
    await sleep(3000);
    closeApp();
    await openShowcase();
    capture('letra-maxima-topo');
    await tap('Apagar remédio', shows('Apagar o Remédio A?'));
    capture('letra-maxima-dialogo');
    await tap('Apagar tudo', isGone('Apagar o Remédio A?'));
    capture('letra-maxima-depois');
    await until('a confirmação chegou', shows('Confirmações: 1'), { act: scrollUp });
  } finally {
    shell('wm', 'size', 'reset');
    shell('wm', 'density', 'reset');
    shell('settings', 'put', 'system', 'font_scale', '1.0');
  }
});

const DATABASE = 'http://127.0.0.1:8080/v1/projects/demo-med-tracker/databases/(default)/documents';
async function countOnServer(collection) {
  const response = await fetch(`${DATABASE}/${collection}`, { headers: { Authorization: 'Bearer owner' } });
  return (await response.json()).documents?.length ?? 0;
}
async function countMedications() {
  const [{ name }] = (await (await fetch(`${DATABASE}/users`, { headers: { Authorization: 'Bearer owner' } })).json()).documents;
  const uid = name.split('/').at(-1);
  return Promise.all(['medications', 'schedules'].map((collection) => countOnServer(`users/${uid}/${collection}`)));
}

/** Lê o AsyncStorage direto do disco do aparelho. Exige root e o app fechado. */
function storedAccountKeys() {
  closeApp();
  const folder = `/data/data/${PACKAGE}/databases`;
  for (const file of shell('ls', folder).split(/\s+/).filter((name) => /^RKStorage(-wal)?$/.test(name))) {
    writeFileSync(path.join(EVIDENCE, file), readBytes('cat', `${folder}/${file}`));
  }
  const file = path.join(EVIDENCE, 'RKStorage');
  const database = new DatabaseSync(file);
  const keys = database.prepare('SELECT key FROM catalystLocalStorage').all().map(({ key }) => key);
  database.close();
  for (const name of [file, `${file}-wal`, `${file}-shm`]) rmSync(name, { force: true });
  assert.ok(keys.length > 0, 'o armazenamento do app deveria ter algo');
  return keys.filter((key) => key.startsWith('account/')).map((key) => key.replace(/^account\/[^/]+\//, '').replace(/\d+$/, 'N')).sort();
}

async function openTestMedications() {
  closeApp();
  openApp();
  await until('o app abre na conta', shows(HOME), { timeout: 60_000 });
  openLink(`${SCHEME}:///remedios-teste`);
  await until('a tela de teste abre', shows('Remédios de teste'));
}

const PENDING = 'Remédio: esperando envio';
const SENT = 'Remédio: enviado';

test('cadastro sem internet sobrevive ao fechamento e sobe uma vez; depois, aparece sem internet', async () => {
  const total = (screen) => pick(screen, /^(Remédio|Agenda): /).length;
  await openTestMedications();
  await until('o servidor respondeu', shows('Fonte: servidor'));
  setAirplaneMode(true);
  try {
    await tap('Cadastrar', shows(PENDING));
    assert.deepEqual(storedAccountKeys(), ['confirmed/medications', 'confirmed/schedules', 'unsent/N']);
    await openTestMedications();
    assert.equal(total(await until('continua na tela', shows(PENDING))), 2);
    capture('cadastro-sem-rede');
    assert.deepEqual(await countMedications(), [0, 0]);
  } finally {
    setAirplaneMode(false);
  }
  assert.equal(total(await until('subiu', shows(SENT), { timeout: 120_000 })), 2);
  assert.deepEqual(await countMedications(), [1, 1]);

  assert.deepEqual(storedAccountKeys(), ['confirmed/medications', 'confirmed/schedules']);
  setAirplaneMode(true);
  try {
    await openTestMedications();
    const screen = await until('a cópia aparece sem internet', shows(SENT));
    assert.ok(shows('Fonte: aparelho')(screen));
    assert.equal(total(screen), 2);
    capture('copia-sem-rede');
  } finally {
    setAirplaneMode(false);
  }
  assert.deepEqual(await countMedications(), [1, 1]);
});

test('a cópia de um celular para outro não leva nada do app', () => {
  const PARAMETERS = 'backup_local_transport_parameters';
  const backUp = () => {
    const result = shell('bmgr', 'backupnow', PACKAGE).trim();
    report(result.replaceAll('\n', '; '));
    return result;
  };
  shell('bmgr', 'enable', 'true');
  report(shell('bmgr', 'transport', 'com.android.localtransport/.LocalTransport').trim());
  try {
    // Na cópia comum, `allowBackup: false` basta: o Android nem tenta.
    assert.match(backUp(), /Backup is not allowed/);
    // Na passagem direta entre aparelhos, ele não vale (Android 12 em diante), e só as regras de extração protegem.
    shell('settings', 'put', 'secure', PARAMETERS, 'is_device_transfer=true');
    assert.doesNotMatch(backUp(), /Backup is not allowed/);
    assert.match(shell('logcat', '-d', '-s', 'LocalTransport:V'), /Declining backup of size 0\b/, 'deveria haver zero bytes a copiar');
  } finally {
    shell('settings', 'delete', 'secure', PARAMETERS);
    shell('bmgr', 'enable', 'false');
  }
});

test('excluir a conta: sem internet não apaga nada; com ela, apaga tudo, e entrar de novo começa do zero', async () => {
  const profiles = () => countOnServer('users');
  closeApp();
  openApp();
  await until('o app abre na conta', shows(HOME), { timeout: 60_000 });
  await tap('Ajustes', shows('Excluir minha conta'));
  assert.equal(await profiles(), 1);
  setAirplaneMode(true);
  try {
    await tap('Excluir minha conta', shows('Excluir para sempre'));
    capture('excluir-confirmacao');
    await tap('Excluir para sempre', shows('Para excluir a conta, é preciso estar conectado à internet. Nada foi apagado.'));
    capture('excluir-sem-rede');
  } finally {
    setAirplaneMode(false);
  }
  assert.equal(await profiles(), 1);
  await tap('Excluir minha conta', shows('Excluir para sempre'));
  const isErased = shows(/^Conta excluída\./);
  const asksIdentity = shows('Confirmar com o Google');
  // Quem entrou há mais de 4 minutos confirma antes (DEC-34). Aqui, depende da velocidade do emulador.
  const screen = await tap('Excluir para sempre', (elements) => isErased(elements) || asksIdentity(elements));
  if (asksIdentity(screen)) {
    capture('excluir-identidade');
    assert.equal(await profiles(), 1);
    await tap('Confirmar com o Google', isErased);
  }
  capture('excluir-fim');
  assert.equal(await profiles(), 0);
  await failRealSignIn();
  await tap(SIGN_IN, shows(CONSENT));
  assert.deepEqual(storedAccountKeys(), []);
});

test('nenhum dado da conta foi para o log do aparelho', () => {
  assert.doesNotMatch(shell('logcat', '-d', '-s', 'ReactNativeJS'), /firebase|documents\//i);
});

test('o app não parou de responder em nenhum momento', () => {
  assert.deepEqual(notRespondingReports().filter((text) => text.startsWith(APP_NAME)), []);
  assert.doesNotMatch(shell('logcat', '-d', '-b', 'crash'), new RegExp(PACKAGE.replaceAll('.', '\\.')));
});
