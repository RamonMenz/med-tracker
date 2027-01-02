// Lê e toca a tela de um aparelho Android só com `adb`. Adaptado de tools/e2e-android/e2e.mjs do Aferi.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const KEYCODE_BACK = '4';
/** Login e banco, no computador. */
const EMULATOR_PORTS = ['9099', '8080'];

export const report = (text) => process.stdout.write(`# ${text}\n`);

const ADB_TIMEOUT = 180_000;
/**
 * Às vezes, um comando nunca responde: sem limite, o teste ficava parado até o GitHub o cancelar. Um gesto conta
 * como perdido, e quem o pediu já repete o que não surtiu efeito. O resto é pedido de novo, uma vez.
 */
function runAdb(args, options = {}, isRetry = false) {
  try {
    return execFileSync('adb', args, { maxBuffer: 64 * 1024 * 1024, timeout: ADB_TIMEOUT, killSignal: 'SIGKILL', ...options });
  } catch (error) {
    if (error.code !== 'ETIMEDOUT') throw error;
    report(`o adb não respondeu em ${ADB_TIMEOUT / 1000} s: ${args.join(' ')}`);
    if (args[0] === 'shell' && args[1] === 'input') return '';
    if (isRetry) throw error;
    return runAdb(args, options, true);
  }
}
export const adb = (...args) => runAdb(args, { encoding: 'utf8' });
export const shell = (...args) => adb('shell', ...args);
export const readBytes = (...command) => runAdb(['exec-out', ...command]);
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** `adb shell` junta os argumentos numa linha só: sem aspas, `&` e `?` seriam lidos pelo shell. */
export const quote = (text) => `'${text}'`;

let version = 0;
/** Nível da API: 29 é o Android 10; 34, o 14. */
export const sdk = () => (version ||= Number(shell('getprop', 'ro.build.version.sdk')));

const decode = (value) =>
  value
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

const NOT_RESPONDING = /isn't responding$/;
const notResponding = [];
export const notRespondingReports = () => [...notResponding];

/** O que está à vista: nomes que o leitor de tela diria, posição em pixels e estado. */
export function readScreen() {
  let xml;
  try {
    xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
  } catch {
    return []; // O Android às vezes não consegue ler a tela; quem chama tenta de novo.
  }
  const elements = [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const attribute = (name) => decode(new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1] ?? '');
    const [left, top, right, bottom] = (attribute('bounds').match(/-?\d+/g) ?? []).map(Number);
    if (!(right > left && bottom > top)) return [];
    return [
      {
        names: [attribute('content-desc'), attribute('text')].filter(Boolean),
        package: attribute('package'),
        left, top, right, bottom,
        isField: attribute('class') === 'android.widget.EditText',
        // Pelo papel, e não pela classe: ela muda de uma tela do Android para outra.
        isCheckable: attribute('checkable') === 'true',
        isFocused: attribute('focused') === 'true',
        isTouchable: attribute('clickable') === 'true',
        isChecked: attribute('checked') === 'true',
      },
    ];
  });

  // Este aviso cobre a tela até alguém responder. Fica contado: se for do app, o teste falha no fim.
  const dialog = pick(elements, NOT_RESPONDING)[0];
  if (!dialog) return elements;
  notResponding.push(dialog.names[0]);
  report(`ANR: ${dialog.names[0]}`);
  const answer = pick(elements, 'Wait')[0] ?? pick(elements, 'Close app')[0];
  if (answer) press(answer);
  return [];
}

const matches = (name, target) => (typeof target === 'string' ? name === target : target.test(name));
export const pick = (screen, target) => screen.filter(({ names }) => names.some((name) => matches(name, target)));
export const shows = (target) => (screen) => pick(screen, target).length > 0;
/** Tela vazia é leitura que falhou, não prova de que algo sumiu. */
export const isGone = (target) => (screen) => screen.length > 0 && !shows(target)(screen);

/** Menos que isto à vista é só a beirada de algo que a rolagem ainda não trouxe. */
const MIN_VISIBLE_DP = 16;

/** Toca no meio. Com só a beirada à vista, rola em direção a ela, e devolve `false`: o toque cairia fora. */
export function press({ left, top, right, bottom }) {
  if (bottom - top < MIN_VISIBLE_DP * pixelsPerDp()) {
    if (top > displaySize().height / 2) scrollDown();
    else scrollUp();
    return false;
  }
  shell('input', 'tap', String(Math.round((left + right) / 2)), String(Math.round((top + bottom) / 2)));
  return true;
}

/** Lê a tela até `isDone`, chamando `act` a cada leitura que ainda não chegou lá. */
export async function until(description, isDone, { timeout = 60_000, act = () => {} } = {}) {
  const start = Date.now();
  let screen = [];
  while (Date.now() - start < timeout) {
    screen = readScreen();
    if (isDone(screen)) {
      report(`ok (${((Date.now() - start) / 1000).toFixed(1)} s): ${description}`);
      return screen;
    }
    act(screen);
    await sleep(500);
  }
  return assert.fail(`tempo esgotado: ${description}. Visível: ${screen.flatMap(({ names }) => names).join(' | ')}`);
}

let isLandscape = false;
/**
 * Deita ou levanta o aparelho, com o app já na frente. Sempre que o app fecha, a tela inicial, que só fica em pé,
 * levanta o aparelho e muda a escolha: depois de abrir o app, é preciso chamar de novo.
 */
export async function setLandscape(isOn) {
  for (let attempt = 1; ; attempt += 1) {
    shell('settings', 'put', 'system', 'accelerometer_rotation', '0');
    shell('settings', 'put', 'system', 'user_rotation', isOn ? '1' : '0');
    await sleep(3000);
    const pixels = readBytes('screencap');
    if (pixels.readUInt32LE(0) > pixels.readUInt32LE(4) === isOn) break;
    assert.ok(attempt < 10, `a tela deveria ter ficado ${isOn ? 'deitada' : 'em pé'}`);
  }
  isLandscape = isOn;
}

function displaySize() {
  const sizes = [...shell('wm', 'size').matchAll(/(\d+)x(\d+)/g)];
  const [, short, long] = sizes.at(-1).map(Number);
  return isLandscape ? { width: long, height: short } : { width: short, height: long };
}
export const displayWidth = () => displaySize().width;
/** Pixels por dp. O valor trocado pelo teste vem depois do original. */
export const pixelsPerDp = () => Number([...shell('wm', 'density').matchAll(/density: (\d+)/g)].at(-1)[1]) / 160;

function drag(from, to) {
  const { width, height } = displaySize();
  const x = String(Math.round(width / 2));
  shell('input', 'swipe', x, String(Math.round(from * height)), x, String(Math.round(to * height)), '300');
}
export const scrollDown = () => drag(0.6, 0.35);
export const scrollUp = () => drag(0.35, 0.6);
/** Passos curtos, para nenhum botão passar direto entre duas leituras de uma tela baixa. */
const creepDown = () => drag(0.6, 0.48);
const creepUp = () => drag(0.48, 0.6);
/** Um arremesso, para atravessar uma lista longa; com -1, para cima. */
export function fling(direction = 1, fromLeft = displaySize().width / 2) {
  const { height } = displaySize();
  const x = String(Math.round(fromLeft));
  const [from, to] = [0.5 + 0.3 * direction, 0.5 - 0.3 * direction].map((part) => String(Math.round(part * height)));
  shell('input', 'swipe', x, from, x, to, '60');
}

/** Procura rolando para baixo e, se não achar, para cima; repete o toque se nada mudar em `repeatAfter` ms. */
export function tap(target, isDone, { timeout = 90_000, repeatAfter = 10_000 } = {}) {
  let lastTap = 0;
  let steps = 0;
  return until(`toque em ${target}`, isDone, {
    timeout,
    act: (screen) => {
      const found = pick(screen, target);
      const element = found.find(({ isTouchable }) => isTouchable) ?? found[0];
      if (!element && lastTap === 0) {
        if (Math.floor(steps / 8) % 2 === 0) scrollDown();
        else scrollUp();
        steps += 1;
      } else if (element && Date.now() - lastTap > repeatAfter) {
        if (press(element)) lastTap = Date.now();
      }
    },
  });
}

/** Marca uma opção ou caixa e espera ela constar como marcada: com o emulador lento, o Android às vezes perde o toque. */
export const mark = (target) => tap(target, (screen) => pick(screen, target).some(({ isChecked }) => isChecked));

/**
 * O desenho da tela, sem a barra de status, que tem o relógio. Dois iguais: a tela parou de andar. Os nomes não
 * bastam: um texto mais alto que a tela ocupa o mesmo lugar depois de rolar.
 */
export function readPicture() {
  const pixels = readBytes('screencap');
  const rowBytes = pixels.readUInt32LE(0) * 4;
  return createHash('sha1').update(pixels.subarray(16 + rowBytes * Math.round(40 * pixelsPerDp()))).digest('hex');
}

/** Rola até o botão estar inteiro à vista: tocar numa beirada só rolaria a tela. No fim da tela, volta procurando. */
export function find(label) {
  const isWhole = ({ top, bottom }) => bottom - top >= 40 * pixelsPerDp();
  return search(`o botão ${label}`, (elements) => pick(elements, label).some(isWhole), scrollDown, scrollUp);
}
/** O mesmo, em passos curtos, até `isDone`. */
export const searchSlowly = (description, isDone) => search(description, isDone, creepDown, creepUp);

async function search(description, isDone, down, up) {
  let scroll = down;
  let previous = '';
  await until(description, isDone, {
    timeout: 240_000,
    act: () => {
      const picture = readPicture();
      if (picture === previous) scroll = scroll === down ? up : down;
      previous = picture;
      scroll();
    },
  });
}
export async function findInSettings(label) {
  await tap('Ajustes', shows('Lembretes'));
  await find(label);
}

/** Toca num campo até o teclado abrir. */
export const focus = (label) => tap(label, () => keyboardTop() !== null);

/** Topo do teclado, em pixels, ou `null` com ele fechado. */
export function keyboardTop() {
  if (sdk() < 30) {
    if (!/mInputShown=true/.test(shell('dumpsys', 'input_method'))) return null;
    // A janela do teclado ocupa a tela toda, e diz quanto dela, no alto, não é teclado.
    const keyboard = shell('dumpsys', 'window', 'InputMethod');
    const [, offset] = /mGivenContentInsets=\[\d+,(\d+)\]/.exec(keyboard) ?? [];
    const [, start] = /\bmFrame=\[\d+,(\d+)\]/.exec(keyboard) ?? [];
    return offset === undefined || start === undefined ? assert.fail(`teclado aberto, e posição não lida: ${keyboard}`) : Number(start) + Number(offset);
  }
  const [, top] = /type=ime frame=\[\d+,(\d+)\]\[\d+,\d+\][^\n]*visible=true/.exec(shell('dumpsys', 'window')) ?? [];
  return top === undefined ? null : Number(top);
}

/** Antes do Android 11, exige root. */
export function setAirplaneMode(isOn) {
  if (sdk() >= 30) {
    shell('cmd', 'connectivity', 'airplane-mode', isOn ? 'enable' : 'disable');
    return;
  }
  shell('settings', 'put', 'global', 'airplane_mode_on', isOn ? '1' : '0');
  shell('am', 'broadcast', '-a', 'android.intent.action.AIRPLANE_MODE', '--ez', 'state', String(isOn));
}

/** O adb reinicia ao mudar. Logo depois de o aparelho ligar, ele às vezes recusa o pedido ou cai: então, pede de novo. */
export async function becomeRoot() {
  for (let attempt = 1; ; attempt += 1) {
    try {
      adb('root');
      await sleep(3000);
      adb('wait-for-device');
      if (shell('id', '-u').trim() === '0') return;
    } catch (error) {
      if (attempt === 10) throw error;
      report(`adb root, tentativa ${attempt}: ${error.message.trim().replaceAll('\n', ' ')}`);
    }
    assert.ok(attempt < 10, 'o aparelho deveria aceitar o root');
    await sleep(3000);
  }
}

/** Os servidores param de responder, sem recusar a conexão, como com sinal fraco. Exige root. */
export function muteServer(isOn) {
  // Uma regra por porta: o Android 10 não sabe juntar as duas.
  for (const port of EMULATOR_PORTS) shell('iptables', isOn ? '-I' : '-D', 'OUTPUT', '-p', 'tcp', '--dport', port, '-j', 'DROP');
}
/** Pacotes que ficaram sem resposta desde `muteServer(true)`. */
export const mutedPackets = () =>
  shell('iptables', '-L', 'OUTPUT', '-v', '-n', '-x')
    .split('\n')
    .filter((line) => EMULATOR_PORTS.includes(/dpt:(\d+)/.exec(line)?.[1]))
    .reduce((sum, line) => sum + Number(line.trim().split(/\s+/)[0]), 0);

const luminance = (color) =>
  [16, 8, 0]
    .map((shift) => ((color >> shift) & 255) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);

/** Cor mais comum de cada retângulo, o brilho dela (0 é preto, 1 é branco) e o contraste do ponto que mais se destaca dela. */
export function readColors(areas) {
  const pixels = readBytes('screencap');
  const width = pixels.readUInt32LE(0);
  return areas.map(([left, top, right, bottom]) => {
    const counts = new Map();
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        const color = pixels.readUIntBE(16 + (y * width + x) * 4, 3);
        counts.set(color, (counts.get(color) ?? 0) + 1);
      }
    }
    const [[background]] = [...counts].sort((a, b) => b[1] - a[1]);
    const base = luminance(background);
    const contrast = Math.max(
      ...[...counts.keys()].map(luminance).map((other) => (Math.max(base, other) + 0.05) / (Math.min(base, other) + 0.05)),
    );
    return { background: `#${background.toString(16).padStart(6, '0').toUpperCase()}`, brightness: base, contrast };
  });
}
