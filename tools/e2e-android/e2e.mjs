// Abre o APK de teste num emulador Android e confere as peças de tela. Uso: ver README.md.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, afterEach, before, test } from 'node:test';

import {
  adb, becomeRoot, displayWidth, findInSettings, fling, focus, isGone, KEYCODE_BACK, keyboardTop, mark, mutedPackets, muteServer, notRespondingReports, pick,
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

/** Há doses às 00:00 e às 23:59: perto da meia-noite, o app não pergunta nada, e a que falta já passou. */
function setClockToMidday() {
  const offset = 12 - new Date().getUTCHours();
  // Nestes nomes o sinal é ao contrário.
  const zone = `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`;
  shell('settings', 'put', 'global', 'auto_time_zone', '0');
  shell('cmd', 'alarm', 'set-timezone', zone);
  assert.match(shell('date', '+%H').trim(), /^1[23]$/, `o aparelho deveria estar em ${zone}`);
}

before(async () => {
  assert.ok(APK, 'defina E2E_APK com o caminho do APK');
  mkdirSync(EVIDENCE, { recursive: true });
  // O emulador tem teclado físico: sem isto, o da tela não aparece.
  shell('settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1');
  setSystemTheme('claro');
  setClockToMidday();
  adb('install', '-r', APK);
});

afterEach((context) => capture(`fim-${context.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}`));

after(() => {
  writeFileSync(path.join(EVIDENCE, 'logcat.txt'), adb('logcat', '-d', '-t', '5000'));
  report(shell('logcat', '-d', '-s', 'ReactNativeJS:W', 'AndroidRuntime:E').split('\n').slice(-40).join('\n# '));
});

const SIGN_IN = 'Entrar com o Google';
const CONSENT = 'Autorizo o uso dos meus dados de remédios, horários e doses para registro e lembretes.';
/** A data por extenso, no alto de Hoje: o nome da aba está sempre à vista. */
const HOME = /^(domingo|segunda|terça|quarta|quinta|sexta|sábado), \d\d\/\d\d\/\d{4}$/;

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
  await mark(CONSENT);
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
  await tap('Ajustes', shows('Lembretes'));
  capture('ajustes');
  await findInSettings('Sair da conta');
  capture('ajustes-conta');
  await tap('Sair da conta', shows(SIGN_IN));
  closeApp();
  openApp();
  await until('continua fora da conta', shows(SIGN_IN), { timeout: 30_000 });
  await failRealSignIn();
  await tap(SIGN_IN, shows(HOME));

  // Na mesma abertura: a conta passa a usar outra instância do banco.
  await findInSettings('Sair da conta');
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
  for (let step = 0; step < 8; step += 1) {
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

  for (const name of ['Tomei', 'Adiar', 'Apagar remédio', 'Horário, Escolher horário', 'segunda', '8 horas', 'Lembretes neste aparelho', 'Nome do remédio', 'Quantidade']) {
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
  const checkPickers = async (moment, theme) => {
    for (const field of ['Horário, Escolher horário', 'Dia, Escolher dia']) {
      const screen = await tap(field, shows('OK'));
      await sleep(1500);
      const name = `${moment}: ${field.split(',')[0]}`;
      capture(`tema-${moment}-${field.startsWith('Dia') ? 'calendario' : 'relogio'}`);
      const { left, top, right, bottom } = pick(screen, 'OK')[0];
      const [dialog] = readColors([[left, top, right, bottom]]);
      report(`${name}: OK com ${dialog.contrast.toFixed(1)}:1 sobre ${dialog.background}`);
      if (theme === 'escuro' ? dialog.brightness > 0.2 : dialog.brightness < 0.5) problems.push(`${name} no tema errado: ${dialog.background}`);
      if (dialog.contrast < 4.5) problems.push(`${name}: botão OK ilegível`);
      shell('input', 'keyevent', KEYCODE_BACK);
      await until('fecha sem escolher', (elements) => isGone('OK')(elements) && shows(field)(elements));
    }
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
  await checkPickers('4-escuro', 'escuro');
  closeApp();
  await openShowcase();
  await check('5-escolhido-escuro-reaberto', 'escuro');
  setSystemTheme('escuro');
  await choose('Tema claro');
  await check('6-escolhido-claro-aparelho-escuro', 'claro');
  await checkDialog('6-dialogo-claro');
  await checkPickers('6-claro', 'claro');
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
  await focus('Nome do remédio');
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

/** Letra no máximo do Android 14 e tela de 360 dp de largura. */
async function withLargestText(run) {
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

test('com a letra no máximo e 360 dp de largura, o diálogo pode ser confirmado', async () => {
  await withLargestText(async () => {
    closeApp();
    await openShowcase();
    capture('letra-maxima-topo');
    await tap('Apagar remédio', shows('Apagar o Remédio A?'));
    capture('letra-maxima-dialogo');
    await tap('Apagar tudo', isGone('Apagar o Remédio A?'));
    capture('letra-maxima-depois');
    await until('a confirmação chegou', shows('Confirmações: 1'), { act: scrollUp });
  });
});

const DATABASE = 'http://127.0.0.1:8080/v1/projects/demo-med-tracker/databases/(default)/documents';
async function countOnServer(collection) {
  const response = await fetch(`${DATABASE}/${collection}`, { headers: { Authorization: 'Bearer owner' } });
  return (await response.json()).documents?.length ?? 0;
}
async function readUid() {
  const [{ name }] = (await (await fetch(`${DATABASE}/users`, { headers: { Authorization: 'Bearer owner' } })).json()).documents;
  return name.split('/').at(-1);
}
async function countMedications() {
  const uid = await readUid();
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

async function openMedications() {
  closeApp();
  openApp();
  await until('o app abre na conta', shows(HOME), { timeout: 60_000 });
  // Sem nenhum remédio, Hoje também tem "Cadastrar remédio".
  await tap('Remédios', (screen) => shows('Cadastrar remédio')(screen) && isGone(HOME)(screen));
}

/** `text` sem acento nem espaço: é o que o `input` do Android sabe digitar. */
async function type(label, text) {
  await focus(label);
  shell('input', 'text', text);
  await until('o texto digitado aparece', shows(text));
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('o teclado fecha', () => keyboardTop() === null);
}

/** Marca uma opção e espera o que ela mostra, rolando até lá. */
async function choose(label, next) {
  await mark(label);
  await until(`${label} mostra ${next}`, shows(next), { act: scrollDown });
}

const PENDING = 'Pendente de sincronização';
const FROM_DEVICE = 'Mostrando o que está guardado neste aparelho. O servidor ainda não respondeu.';
const inList = (name) => (screen) => shows('Cadastrar remédio')(screen) && shows(name)(screen);

test('cadastro sem internet, pela tela e pelo relógio do Android, sobrevive ao fechamento e sobe uma vez; depois, aparece sem internet', async () => {
  await openMedications();
  await until('o servidor confirmou que não há nada', shows('Nenhum remédio cadastrado.'));
  setAirplaneMode(true);
  try {
    await tap('Cadastrar remédio', shows('Novo remédio'));
    await type('Nome do remédio', 'RemedioA');
    await type('Quantidade', '1comprimido');
    capture('cadastro-preenchido');
    await choose('Em horários fixos', 'Horário 1, Escolher horário');

    await tap('Horário 1, Escolher horário', shows('OK'));
    shell('input', 'keyevent', KEYCODE_BACK);
    await until('fechar o relógio não escolhe nada', shows('Horário 1, Escolher horário'));
    await tap('Horário 1, Escolher horário', shows('OK'));
    await sleep(1500);
    capture('cadastro-relogio');
    assert.ok(isGone(/^(AM|PM)$/)(readScreen()), 'o relógio deveria ser de 24 horas');
    const [time] = shell('date', '+%H:%M').trim().split(' ');
    const screen = await tap('OK', shows(/^Horário 1, \d\d:\d\d$/));
    const chosen = pick(screen, /^Horário 1, \d/)[0].names[0].slice(-5);
    const minutes = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
    const difference = (minutes(time) - minutes(chosen) + 1440) % 1440;
    assert.ok(difference <= 5, `o relógio abre na hora do aparelho, na zona dele: ${chosen}, e são ${time}`);

    await tap('Salvar', shows('Ligar lembretes'));
    capture('convite-dos-lembretes');
    await tap('Agora não', (elements) => inList('RemedioA')(elements) && isGone('Ligar lembretes')(elements));
    await until('esperando envio', shows(PENDING));
    assert.deepEqual(storedAccountKeys(), ['confirmed/doses', 'confirmed/medications', 'confirmed/schedules', 'unsent/N']);
    await openMedications();
    const list = await until('continua na lista', (elements) => inList('RemedioA')(elements) && shows(PENDING)(elements));
    assert.equal(pick(list, 'RemedioA').length, 1);
    assert.ok(isGone('Ligar lembretes')(list), 'o convite não volta');
    assert.ok(shows(`Todos os dias: ${chosen}`)(list));
    capture('cadastro-sem-rede');
    assert.deepEqual(await countMedications(), [0, 0]);
  } finally {
    setAirplaneMode(false);
  }
  const sent = await until('subiu', (screen) => inList('RemedioA')(screen) && isGone(PENDING)(screen), { timeout: 120_000 });
  assert.equal(pick(sent, 'RemedioA').length, 1);
  assert.deepEqual(await countMedications(), [1, 1]);

  assert.deepEqual(storedAccountKeys(), ['confirmed/doses', 'confirmed/medications', 'confirmed/schedules']);
  setAirplaneMode(true);
  try {
    await openMedications();
    const screen = await until('a cópia aparece sem internet', (elements) => inList('RemedioA')(elements) && shows(FROM_DEVICE)(elements));
    assert.ok(isGone(PENDING)(screen));
    capture('copia-sem-rede');
  } finally {
    setAirplaneMode(false);
  }
  assert.deepEqual(await countMedications(), [1, 1]);
});

test('com a letra no máximo e 360 dp de largura, dá para cadastrar um remédio a cada 12 horas', () =>
  withLargestText(async () => {
    /** Guarda uma captura e confere que nada sai da tela para os lados. */
    const check = (name) => {
      capture(`letra-maxima-${name}`);
      for (const { names, left, right } of readScreen()) {
        if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
      }
    };
    await openMedications();
    await tap('Cadastrar remédio', shows('Novo remédio'));
    await type('Nome do remédio', 'RemedioB');
    await until('o próximo campo', (screen) => pick(screen, 'Quantidade').some(({ isField }) => isField), { act: scrollDown });
    await type('Quantidade', '5ml');
    check('cadastro-1');
    await choose('A cada tantas horas', '12 horas');
    check('cadastro-2');
    await choose('12 horas', 'Primeiro horário, Escolher horário');
    check('cadastro-3');
    await tap('Primeiro horário, Escolher horário', shows('OK'));
    await sleep(1500);
    capture('letra-maxima-relogio');
    await until('a prévia dos horários', shows(/^Horários: \d\d:\d\d e \d\d:\d\d, todos os dias\.$/), {
      act: (screen) => {
        const [ok] = pick(screen, 'OK');
        if (ok) press(ok);
        else scrollDown();
      },
    });
    check('cadastro-4');
    await until('o fim do formulário', shows('Salvar'), { act: scrollDown });
    check('cadastro-5');
    await tap('Salvar', shows('Cadastrar remédio'));
    await until('na lista', shows('RemedioB'), { act: scrollDown });
    check('lista');
  }));

test('mudar um remédio, sair pelo botão Voltar e abrir outro não mistura os dados; encerrar vale só para ele', async () => {
  const fieldShows = (label, text) => (screen) => pick(screen, label).some(({ isField, names }) => isField && names.includes(text));
  await openMedications();
  await until('o remédio A na lista', shows('Mudar, RemedioA'), { act: scrollDown });
  await tap('Mudar, RemedioA', fieldShows('Nome do remédio', 'RemedioA'));
  capture('mudar-a');
  // Escreve no campo do A e desiste.
  await focus('Nome do remédio');
  shell('input', 'text', 'Mexido');
  await until('o texto muda', (screen) => !fieldShows('Nome do remédio', 'RemedioA')(screen));
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('o teclado fecha', () => keyboardTop() === null);
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('volta à lista', shows('Cadastrar remédio'), { act: scrollUp });

  await until('o remédio B na lista', shows('Mudar, RemedioB'), { act: scrollDown });
  await tap('Mudar, RemedioB', fieldShows('Nome do remédio', 'RemedioB'));
  assert.ok(fieldShows('Quantidade', '5ml')(readScreen()), 'a quantidade é a do B');
  capture('mudar-b');
  const before = await countMedications();
  await until('o botão de encerrar', shows('Encerrar uso'), { act: scrollDown });
  await tap('Encerrar uso', shows('Encerrar o uso de RemedioB?'));
  await sleep(1500);
  capture('encerrar');
  await until('volta à lista, encerrado', shows('Uso encerrado'), {
    act: (screen) => {
      const [confirm] = pick(screen, 'Encerrar uso').slice(-1);
      if (shows('Encerrar o uso de RemedioB?')(screen) && confirm) press(confirm);
      else scrollDown();
    },
  });
  await until('o remédio A continua em uso', (screen) => shows('RemedioA')(screen) && shows('Em uso')(screen), { act: scrollUp });
  const deadline = Date.now() + 60_000;
  while ((await countMedications())[1] === before[1] && Date.now() < deadline) await sleep(1000);
  assert.deepEqual(await countMedications(), [before[0], before[1] + 1], 'uma versão a mais, e nenhum remédio a mais');
});

test('apagar um remédio: sem internet não apaga nada; com ela, some da lista e do servidor; interrompido, continua ao abrir', async () => {
  await openMedications();
  await until('o remédio B na lista', shows('Mudar, RemedioB'), { act: scrollDown });
  await tap('Mudar, RemedioB', shows('Retomar uso'));
  const before = await countMedications();
  /** Da tela do remédio até `isDone`, passando pela confirmação. */
  const eraseIt = (description, isDone) =>
    until(description, isDone, {
      timeout: 120_000,
      act: (screen) => {
        const [target] = [...pick(screen, 'Apagar para sempre'), ...pick(screen, 'Apagar remédio')];
        if (target) press(target);
        else scrollDown();
      },
    });
  setAirplaneMode(true);
  try {
    await eraseIt('a confirmação, sem poder contar', shows('Apagar RemedioB?'));
    await sleep(1500);
    capture('apagar-confirmacao');
    await eraseIt('sem internet, diz', shows('Para apagar o remédio, é preciso estar conectado à internet. Nada foi apagado.'));
    capture('apagar-sem-rede');
  } finally {
    setAirplaneMode(false);
  }
  assert.deepEqual(await countMedications(), before);
  await eraseIt('volta à lista', shows('Cadastrar remédio'));
  await until('o B some, e o A fica', (screen) => shows('RemedioA')(screen) && isGone('RemedioB')(screen));
  const waitForCounts = async (medicationCount, scheduleCount) => {
    const deadline = Date.now() + 60_000;
    while ((await countMedications()).join() !== [medicationCount, scheduleCount].join() && Date.now() < deadline) await sleep(1000);
    assert.deepEqual(await countMedications(), [medicationCount, scheduleCount]);
  };
  await waitForCounts(1, 1);

  // A marca já está no servidor, e o app fechou antes de apagar o resto.
  closeApp();
  const collection = `${DATABASE}/users/${await readUid()}/medications`;
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const [{ name }] = (await (await fetch(collection, { headers })).json()).documents;
  const marked = await fetch(`${collection}/${name.split('/').at(-1)}?updateMask.fieldPaths=status`, {
    method: 'PATCH', headers, body: JSON.stringify({ fields: { status: { stringValue: 'deleting' } } }),
  });
  assert.ok(marked.ok);
  await openMedications();
  await waitForCounts(0, 0);
  await until('a lista vazia', shows('Nenhum remédio cadastrado.'));
});

const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
const text = (value) => ({ stringValue: value });
const none = { nullValue: null };

/** Grava direto no servidor, como se viesse de outro aparelho. */
async function saveOnServer(document, fields) {
  const response = await fetch(`${DATABASE}/users/${await readUid()}/${document}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
  });
  assert.ok(response.ok);
}

const seedMedication = (id, name) =>
  saveOnServer(`medications/${id}`, {
    name: text(name), note: none, status: text('active'), createdAt: { timestampValue: daysAgo(10) }, updatedAt: { timestampValue: daysAgo(10) },
  });

/** Uma versão da agenda que vale desde `start` dias atrás. Sem horários, encerra o uso. */
const seedSchedule = (id, start, times) =>
  saveOnServer(`schedules/agenda-${id}-${start}`, {
    medicationId: text(id), kind: text(times.length ? 'fixed' : 'stopped'), doseLabel: text('1comprimido'), times: { arrayValue: { values: times.map(text) } },
    weekdays: none, intervalHours: none, effectiveFrom: text(`${daysAgo(start).slice(0, 10)}T00:00`), endDate: none, createdAt: { timestampValue: daysAgo(start) },
  });

test('Hoje mostra as doses por horário; sem internet, não afirma que falta registro; e cabe com a letra no máximo', async () => {
  // Um remédio de dez dias atrás, com uma dose que já passou e uma que falta.
  closeApp();
  await seedMedication('C', 'RemedioC');
  await seedSchedule('C', 10, ['00:00', '23:59']);

  openApp();
  const screen = await until('as doses de hoje', (elements) => shows('00:00')(elements) && shows('Sem registro')(elements), { timeout: 60_000 });
  assert.ok(shows('RemedioC')(screen) && shows('1comprimido')(screen));
  await until('a que falta', (elements) => shows('23:59')(elements) && shows('Prevista')(elements), { act: scrollDown });
  capture('hoje');
  await until('a quem perguntar', shows(/^Em dúvida sobre uma dose sem registro\?/), { act: scrollDown });
  await tap('Ver as doses de ontem', shows('Doses do dia'));
  capture('hoje-ontem');
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('volta a Hoje', shows(HOME), { act: scrollUp });
  await until('a dose que passou', shows('Sem registro'), { act: scrollUp });

  setAirplaneMode(true);
  try {
    // Outro aparelho pode registrar a dose enquanto este está sem internet (SEG-08).
    const dropped = await until('a internet cai com o app aberto', shows('Sem registro neste aparelho'), { timeout: 120_000 });
    assert.ok(isGone('Sem registro')(dropped));
    closeApp();
    openApp();
    const offline = await until('sem internet', shows('Sem registro neste aparelho'), { timeout: 60_000 });
    assert.ok(isGone('Sem registro')(offline));
    await until('o aviso', shows(FROM_DEVICE), { act: scrollDown });
    capture('hoje-sem-rede');
  } finally {
    setAirplaneMode(false);
  }

  await withLargestText(async () => {
    closeApp();
    openApp();
    let step = 0;
    const check = (elements) => {
      step += 1;
      capture(`letra-maxima-hoje-${step}`);
      for (const { names, left, right } of elements) {
        if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
      }
    };
    check(await until('a situação', (elements) => shows('RemedioC')(elements) && shows(/^Sem registro/)(elements), { timeout: 60_000, act: (elements) => shows('Hoje')(elements) && scrollDown() }));
    check(await until('o fim da tela', shows('Ver as doses de ontem'), { act: scrollDown }));
  });
});

test('dose registrada sem internet, com a hora escolhida no relógio, sobrevive ao fechamento e sobe uma vez; antes do horário, o app confirma', async () => {
  const [hours, minutes] = shell('date', '+%H:%M').trim().split(':').map(Number);
  const minute = hours * 60 + minutes;
  assert.ok(minute > 35 && minute < 23 * 60 + 20, 'o remédio C tem doses às 00:00 e às 23:59: perto da meia-noite do aparelho, o app não pergunta nada');
  const countDoses = async () => countOnServer(`users/${await readUid()}/doses`);
  const isTaken = (elements) => pick(elements, /^Tomada às \d\d:\d\d$/).length;
  setAirplaneMode(true);
  try {
    closeApp();
    openApp();
    await until('as doses de hoje', shows('RemedioC'), { timeout: 60_000 });
    await tap('Tomei, RemedioC, 00:00', shows('Quando você tomou?'));
    await sleep(1500);
    capture('registrar-quando');
    await tap('Outro horário', shows('A que horas, Escolher horário'));
    await tap('A que horas, Escolher horário', shows('OK'));
    await tap('OK', shows(/^A que horas, \d\d:\d\d$/));
    capture('registrar-outro-horario');
    await tap('Registrar', (elements) => isTaken(elements) === 1 && shows(PENDING)(elements));
    capture('registrar-sem-rede');
    assert.ok(storedAccountKeys().includes('unsent/N'));
    openApp();
    await until('continua registrada e pendente', (elements) => isTaken(elements) === 1 && shows(PENDING)(elements), { timeout: 60_000 });
    assert.equal(await countDoses(), 0);
  } finally {
    setAirplaneMode(false);
  }
  await until('subiu', (elements) => isTaken(elements) === 1 && isGone(PENDING)(elements), { timeout: 120_000 });
  assert.equal(await countDoses(), 1);

  await withLargestText(async () => {
    closeApp();
    openApp();
    await until('as doses de hoje', shows('RemedioC'), { timeout: 60_000 });
    await tap('Tomei, RemedioC, 23:59', shows('Registrar antes do horário?'));
    await sleep(1500);
    capture('letra-maxima-registrar-antes');
    for (const { names, left, right } of readScreen()) {
      if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
    }
    await tap('Registrar', isGone('Registrar antes do horário?'));
  });
  const deadline = Date.now() + 60_000;
  while ((await countDoses()) !== 2 && Date.now() < deadline) await sleep(1000);
  assert.equal(await countDoses(), 2, 'cada dose uma vez');
});

test('Histórico: os dias até o começo; sem internet, diz que pode faltar algo e mostra o registro de hoje; e cabe com a letra no máximo', async () => {
  const incomplete = 'O servidor ainda não respondeu. Esta lista pode estar incompleta.';
  const openHistory = async () => {
    closeApp();
    openApp();
    await until('o app abre na conta', shows('Histórico'), { timeout: 60_000 });
    return tap('Histórico', shows(/^Abrir /));
  };
  const screen = await openHistory();
  assert.ok(shows(/^00:00: RemedioC, 1comprimido$/)(screen) && shows(/^Tomada às/)(screen));
  capture('historico');
  await until('o começo', shows('Não há dias mais antigos.'), { timeout: 180_000, act: scrollDown });
  assert.ok(isGone(incomplete)(readScreen()));
  capture('historico-fim');
  // O dia mais antigo está fora do que Hoje carrega.
  const [oldest] = pick(await until('o botão do dia', shows(/^Abrir /)), /^Abrir /).slice(-1);
  await tap(oldest.names[0], shows('Doses do dia'));
  await until('um dia antigo', shows('Tomei, RemedioC, 00:00'), { act: scrollDown });
  capture('historico-dia-antigo');

  // Só um remédio encerrado, que não aparece em Hoje.
  await seedMedication('D', 'RemedioD');
  await seedSchedule('D', 10, ['12:00']);
  await seedSchedule('D', 5, []);
  await openHistory();
  await tap(/^Filtrar por remédio\. Mostrando todos/, shows(/^RemedioD\./));
  await sleep(1500);
  capture('historico-filtro');
  const filtered = await tap(/^RemedioD\./, (elements) => shows(/^12:00: RemedioD/)(elements) && isGone('Cancelar')(elements));
  assert.ok(shows(/Mostrando só RemedioD$/)(filtered) && isGone(/: RemedioC/)(filtered));
  capture('historico-filtrado');

  setAirplaneMode(true);
  try {
    const offline = await openHistory();
    assert.ok(shows(incomplete)(await until('o aviso', shows(incomplete), { act: scrollUp })));
    // A cópia do aparelho tem os últimos dias: o que Hoje mostra, o Histórico não nega.
    assert.ok(shows(/^Tomada às/)(offline));
    capture('historico-sem-rede');
  } finally {
    setAirplaneMode(false);
  }

  await withLargestText(async () => {
    await openHistory();
    for (let step = 1; step <= 3; step += 1) {
      capture(`letra-maxima-historico-${step}`);
      for (const { names, left, right } of readScreen()) {
        if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
      }
      scrollDown();
    }
    await until('o filtro', shows(/^Filtrar por remédio/), { act: scrollUp });
    await tap(/^Filtrar por remédio/, shows('Filtrar por remédio'));
    await sleep(1500);
    capture('letra-maxima-historico-filtro');
    for (const { names, left, right } of readScreen()) {
      if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
    }
    await tap(/^RemedioD\./, shows(/Mostrando só RemedioD$/));
  });
});

test('registro corrigido sem internet sobrevive ao fechamento e sobe; apagado, a dose volta a ficar sem registro', async () => {
  const doses = `users/${await readUid()}/doses`;
  const isCorrected = (elements) => shows('Pulada')(elements) && shows('Observação: enjoo')(elements);
  closeApp();
  openApp();
  await until('as doses de hoje', shows('RemedioC'), { timeout: 60_000 });
  setAirplaneMode(true);
  try {
    await tap('Corrigir, RemedioC, 00:00', shows('Corrigir registro'));
    await until('o dia e a hora registrados', shows(/^Hora em que tomou, \d\d:\d\d$/), { act: scrollDown });
    capture('corrigir');
    await mark('Pulada');
    await until('pulada não tem hora', isGone(/^Hora em que tomou/));
    await until('a observação à vista', shows('Observação (opcional)'), { act: scrollDown });
    await type('Observação (opcional)', 'enjoo');
    await tap('Salvar', (elements) => isCorrected(elements) && shows(PENDING)(elements));
    capture('corrigida-sem-rede');
    closeApp();
    openApp();
    await until('continua corrigida e pendente', (elements) => isCorrected(elements) && shows(PENDING)(elements), { timeout: 60_000 });
  } finally {
    setAirplaneMode(false);
  }
  await until('subiu', (elements) => isCorrected(elements) && isGone(PENDING)(elements), { timeout: 120_000 });
  assert.equal(await countOnServer(doses), 2, 'corrigir não cria outro registro');

  await withLargestText(async () => {
    closeApp();
    openApp();
    await until('as doses de hoje', shows('RemedioC'), { timeout: 60_000 });
    await tap('Corrigir, RemedioC, 00:00', shows('Corrigir registro'));
    await tap('Apagar registro', shows('Apagar este registro?'));
    await sleep(1500);
    capture('letra-maxima-apagar-registro');
    for (const { names, left, right } of readScreen()) {
      if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
    }
    await until('sem registro de novo', shows('Tomei, RemedioC, 00:00'), {
      act: (elements) => {
        // O botão da pergunta tem o mesmo nome do que a abriu, e vem depois dele.
        const confirm = pick(elements, 'Apagar registro').at(-1);
        if (shows('Apagar este registro?')(elements) && confirm) press(confirm);
        else if (shows('Hoje')(elements)) scrollDown();
      },
    });
  });
  const deadline = Date.now() + 60_000;
  while ((await countOnServer(doses)) !== 1 && Date.now() < deadline) await sleep(1000);
  assert.equal(await countOnServer(doses), 1);
});

test('exportar: o Android recebe o arquivo pronto, e a cópia do app é apagada; sem internet, avisa antes; e cabe com a letra no máximo', async () => {
  const folder = `/data/data/${PACKAGE}/cache/exportacoes`;
  // Sem nenhuma exportação, a pasta não existe.
  const copies = () => shell(`find ${folder} -name '*.csv' 2>/dev/null || true`).split('\n').map((line) => line.trim()).filter(Boolean);
  const openExport = async () => {
    closeApp();
    openApp();
    await until('o app abre na conta', shows('Ajustes'), { timeout: 60_000 });
    await findInSettings('Exportar o histórico');
    return tap('Exportar o histórico', shows('Período'));
  };
  const fitsWidth = () => {
    for (const { names, left, right } of readScreen()) if (names.length) assert.ok(left >= 0 && right <= displayWidth(), `${names[0]} sai da tela`);
  };

  await openExport();
  await tap('Escolher os dias', shows(/^Primeiro dia, /));
  await tap('Primeiro dia, Escolher dia', shows('OK'));
  await sleep(1500);
  capture('exportar-calendario');
  await tap('OK', shows(/^Primeiro dia, \d\d\/\d\d\/\d{4}$/));
  capture('exportar');
  await mark('Últimos 7 dias');
  assert.deepEqual(copies(), []);
  // A lista de destinos é outro app.
  await tap('Exportar', (elements) => elements.length > 0 && !elements.some((element) => element.package === PACKAGE), { timeout: 60_000 });
  await sleep(2000);
  capture('exportar-destinos');
  const files = copies();
  assert.equal(files.length, 1);
  assert.match(files[0], /\/doses-\d{4}-\d\d-\d\d_a_\d{4}-\d\d-\d\d\.csv$/);
  const lines = readBytes('cat', files[0]).toString('utf8').split('\r\n');
  assert.deepEqual(lines.slice(0, 2), ['\uFEFFsep=;', 'data;horario_previsto;remedio;quantidade;situacao;hora_registrada;observacao;enviada_em']);
  const ofC = lines.filter((line) => line.includes(';RemedioC;1comprimido;'));
  // Sete dias com a das 00:00, e a das 23:59 dos seis que já acabaram.
  assert.ok(ofC.length >= 13, `${ofC.length} doses do RemedioC`);
  assert.ok(ofC.some((line) => line.includes(';Sem registro;;;')));
  assert.ok(ofC.some((line) => /;Tomada;\d\d\/\d\d\/\d{4} \d\d:\d\d;/.test(line)));

  shell('input', 'keyevent', KEYCODE_BACK);
  await until('o diálogo fecha', (elements) => shows('Exportar o histórico')(elements) && isGone('Período')(elements));
  assert.equal(copies().length, 1, 'o destino pode ainda estar lendo');
  await openExport();
  assert.deepEqual(copies(), [], 'a cópia que sobrou sai ao abrir o app');

  setAirplaneMode(true);
  try {
    await openExport();
    // O app espera 10 s pelo servidor. Repetido nessa hora, o toque cairia em "Exportar mesmo assim", que aparece no lugar.
    await tap('Exportar', shows('O servidor não respondeu. O arquivo terá só o que está neste aparelho e pode ficar incompleto.'), { repeatAfter: 30_000 });
    capture('exportar-incompleto');
    assert.deepEqual(copies(), []);
    await tap('Cancelar', isGone('Exportar mesmo assim'));
    assert.deepEqual(copies(), []);
  } finally {
    setAirplaneMode(false);
  }

  await withLargestText(async () => {
    await openExport();
    await sleep(1500);
    capture('letra-maxima-exportar');
    fitsWidth();
    await tap('Escolher os dias', shows(/^Primeiro dia, /));
    await until('os botões', shows('Cancelar'), { act: scrollDown });
    capture('letra-maxima-exportar-dias');
    fitsWidth();
    await tap('Cancelar', isGone('Período'));
  });
});

/** Um ano com cinco remédios e oito doses por dia. As de hoje ficam por registrar. */
const YEAR_DAYS = 365;
const YEAR_MEDICATIONS = { P: ['06:00', '14:00', '22:00'], Q: ['08:00', '20:00'], R: ['08:00'], S: ['12:00'], T: ['21:00'] };
async function seedYear() {
  const parent = `users/${await readUid()}/doses`;
  const writes = [];
  for (const [id, times] of Object.entries(YEAR_MEDICATIONS)) {
    await seedMedication(id, `Remedio${id}`);
    await seedSchedule(id, YEAR_DAYS - 1, times);
    for (let days = 1; days < YEAR_DAYS; days += 1) {
      const day = daysAgo(days).slice(0, 10);
      for (const time of times) {
        const moment = { timestampValue: `${day}T${time}:00Z` };
        writes.push({
          update: {
            name: `${DATABASE.slice(DATABASE.indexOf('projects/'))}/${parent}/${id}_${day}_${time}`,
            fields: {
              medicationId: text(id), medicationName: text(`Remedio${id}`), doseLabel: text('1comprimido'), day: text(day), slotTime: text(time),
              scheduledFor: moment, status: text('taken'), takenAt: moment, timeZone: text('Etc/UTC'), note: none, createdAt: moment, updatedAt: moment,
            },
          },
        });
      }
    }
  }
  for (let start = 0; start < writes.length; start += 500) {
    const response = await fetch(`${DATABASE}:commit`, {
      method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: writes.slice(start, start + 500) }),
    });
    assert.ok(response.ok);
  }
  report(`${writes.length} doses gravadas`);
}

/** Quanto tempo, de cada vez, o app ficou sem atender toques durante `action` (tools/emulators/pulse.ts). */
async function stallsDuring(description, action) {
  const start = shell('date', '+%s').trim();
  await action();
  const log = shell('logcat', '-d', '-s', 'ReactNativeJS', '-T', `${start}.000`);
  const stalls = [...log.matchAll(/travada de (\d+) ms/g)].map(([, ms]) => Number(ms));
  const longest = Math.max(0, ...stalls);
  report(`${description}: a maior travada foi de ${longest} ms (${stalls.join(', ') || 'nenhuma acima de 100'})`);
  return longest;
}

test('com um ano de histórico e os lembretes ligados, salvar uma dose não trava a tela', async () => {
  // Cada registro refaz o plano de avisos.
  closeApp();
  shell('pm', 'grant', PACKAGE, 'android.permission.POST_NOTIFICATIONS');
  openLink(`${SCHEME}:///avisos?order=${encodeURIComponent(JSON.stringify({ id: 'ligar', preferences: { isOn: true, showsMedications: true } }))}`);
  await until('os lembretes ligados', shows(/^Pronto ligar,/), { timeout: 90_000 });
  closeApp();
  await seedYear();
  const opening = await stallsDuring('abrir', async () => {
    openApp();
    await until('as doses de hoje', shows('RemedioP'), { timeout: 90_000 });
    await sleep(5000);
  });
  // Abrir sempre para o app por um instante: sem nada aqui, quem parou foi o medidor.
  assert.ok(opening > 0, 'o medidor não mediu nada');

  async function save(state, medication, time) {
    const label = `Pular, Remedio${medication}, ${time}`;
    // Inteiro à vista: tocar numa beirada só rolaria a tela.
    const isWhole = ({ top, bottom }) => bottom - top >= 40 * pixelsPerDp();
    const screen = await until(`o botão de ${label}`, (elements) => pick(elements, label).some(isWhole), { act: scrollDown });
    await sleep(3000);
    const longest = await stallsDuring(`salvar ${state}`, async () => {
      // Sem ler a tela enquanto mede: a leitura também ocupa o aparelho.
      press(pick(screen, label)[0]);
      await sleep(6000);
    });
    await until('a dose salva', isGone(label));
    return longest;
  }
  // Hoje continua rolada até onde estava. Só ela tem estes botões.
  const openToday = () => tap('Hoje', shows(/^(Tomei|Pular|Corrigir|Desfazer), /));
  const saving = { 'sem ter aberto o Histórico': await save('sem ter aberto o Histórico', 'P', '06:00') };
  await tap('Histórico', shows(/^Abrir /));
  await openToday();
  saving['com 30 dias abertos'] = await save('com 30 dias abertos no Histórico', 'Q', '08:00');

  await tap('Histórico', shows(/^Abrir /));
  await stallsDuring('carregar o ano no Histórico', () =>
    until('o começo do ano', shows('Não há dias mais antigos.'), {
      timeout: 600_000,
      act: () => { for (let count = 0; count < 6; count += 1) fling(); },
    }));
  capture('historico-um-ano');
  await openToday();
  // A cada gravação, o emulador do banco reenvia tudo o que está sob escuta; o servidor de verdade, só o que mudou
  // (tools/emulators/README.md). Calado, sobra o trabalho do app.
  muteServer(true);
  try {
    saving['com o ano aberto'] = await save('com o ano aberto no Histórico', 'S', '12:00');
    assert.ok(mutedPackets() > 0, 'o servidor deveria estar mudo');
  } finally {
    muteServer(false);
  }
  await until('subiu', isGone(PENDING), { timeout: 180_000 });
  // Só para constar: inclui o reenvio do ano inteiro.
  await save('com o ano aberto e o reenvio do emulador', 'T', '21:00');

  for (const [state, longest] of Object.entries(saving)) assert.ok(longest <= 500, `${longest} ms ao salvar ${state}`);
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
    // Este transporte recusa o pacote quando há zero bytes a copiar.
    assert.match(backUp(), new RegExp(`${PACKAGE.replaceAll('.', '\\.')} with result: Transport rejected package`));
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
  await findInSettings('Excluir minha conta');
  assert.equal(await profiles(), 1);
  setAirplaneMode(true);
  try {
    await tap('Excluir minha conta', shows('Excluir para sempre'));
    capture('excluir-confirmacao');
    await tap('Excluir para sempre', isGone('Excluir para sempre'));
    await until('o motivo', shows('Para excluir a conta, é preciso estar conectado à internet. Nada foi apagado.'), { act: scrollDown });
    capture('excluir-sem-rede');
  } finally {
    setAirplaneMode(false);
  }
  assert.equal(await profiles(), 1);
  await tap('Excluir minha conta', shows('Excluir para sempre'));
  const isErased = shows(/^Conta excluída\./);
  // O botão que confirma pode estar abaixo do que está à vista.
  const asksIdentity = shows(/^Por segurança, o Google precisa confirmar/);
  // Quem entrou há mais de 4 minutos confirma antes (DEC-34). Aqui, depende da velocidade do emulador.
  await tap('Excluir para sempre', isGone('Excluir para sempre'));
  const screen = await until('o fim ou a confirmação', (elements) => isErased(elements) || asksIdentity(elements), { act: scrollDown });
  if (asksIdentity(screen)) {
    await until('o botão de confirmar', shows('Confirmar com o Google'), { act: scrollDown });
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
