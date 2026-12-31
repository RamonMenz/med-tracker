// Lê e toca a tela de um aparelho Android só com `adb`. Adaptado de tools/e2e-android/e2e.mjs do Aferi.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

export const KEYCODE_BACK = '4';
/** Login e banco, no computador. */
const EMULATOR_PORTS = '9099,8080';

export const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
export const shell = (...args) => adb('shell', ...args);
export const readBytes = (...command) => execFileSync('adb', ['exec-out', ...command], { maxBuffer: 64 * 1024 * 1024 });
export const report = (text) => process.stdout.write(`# ${text}\n`);
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** `adb shell` junta os argumentos numa linha só: sem aspas, `&` e `?` seriam lidos pelo shell. */
export const quote = (text) => `'${text}'`;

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

function displaySize() {
  const sizes = [...shell('wm', 'size').matchAll(/(\d+)x(\d+)/g)];
  const [, width, height] = sizes.at(-1).map(Number);
  return { width, height };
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
/** Um arremesso, para atravessar uma lista longa. */
export function fling() {
  const { width, height } = displaySize();
  const x = String(Math.round(width / 2));
  shell('input', 'swipe', x, String(Math.round(0.8 * height)), x, String(Math.round(0.2 * height)), '60');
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

/** Rola até o botão estar inteiro à vista: tocar numa beirada só rolaria a tela. */
export async function find(label) {
  const isWhole = ({ top, bottom }) => bottom - top >= 40 * pixelsPerDp();
  await until(`o botão ${label}`, (elements) => pick(elements, label).some(isWhole), { act: scrollDown });
}
export async function findInSettings(label) {
  await tap('Ajustes', shows('Lembretes'));
  await find(label);
}

/** Toca num campo até o teclado abrir. */
export const focus = (label) => tap(label, () => keyboardTop() !== null);

/** Topo do teclado, em pixels, ou `null` com ele fechado. */
export function keyboardTop() {
  const [, top] = /type=ime frame=\[\d+,(\d+)\]\[\d+,\d+\][^\n]*visible=true/.exec(shell('dumpsys', 'window')) ?? [];
  return top === undefined ? null : Number(top);
}

export const setAirplaneMode = (isOn) => shell('cmd', 'connectivity', 'airplane-mode', isOn ? 'enable' : 'disable');

/** O adb reinicia ao mudar. */
export async function becomeRoot() {
  adb('root');
  await sleep(3000);
  adb('wait-for-device');
}
/** Os servidores param de responder, sem recusar a conexão, como com sinal fraco. Exige root. */
export const muteServer = (isOn) =>
  shell('iptables', isOn ? '-I' : '-D', 'OUTPUT', '-p', 'tcp', '-m', 'multiport', '--dports', EMULATOR_PORTS, '-j', 'DROP');
/** Pacotes que ficaram sem resposta desde `muteServer(true)`. */
export function mutedPackets() {
  const rule = shell('iptables', '-L', 'OUTPUT', '-v', '-n', '-x').split('\n').find((line) => line.includes(EMULATOR_PORTS));
  return Number(rule?.trim().split(/\s+/)[0]);
}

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
