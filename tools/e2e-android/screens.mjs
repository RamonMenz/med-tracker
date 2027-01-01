// Passa por todas as telas e perguntas do app, com a letra no máximo e com o celular deitado (RNF-02). Uso: ver README.md.
import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, afterEach, before, test } from 'node:test';

import {
  capture, closeApp, CONSENT, countOnServer, DATABASE, EVIDENCE, failRealSignIn, HOME, openApp, openLink, PACKAGE, prepareDevice, readUid, SCHEME, seedMedication, seedSchedule,
  setSystemTheme, SIGN_IN,
} from './app.mjs';
import {
  adb, displayWidth, find, fling, focus, isGone, KEYCODE_BACK, keyboardTop, mark, notRespondingReports, pick, pixelsPerDp, readPicture, report, scrollDown, scrollUp, searchSlowly, setAirplaneMode,
  setLandscape, shell, shows, sleep, tap, until,
} from './device.mjs';

before(prepareDevice);

afterEach((context) => capture(`fim-${context.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}`));

after(() => {
  setAirplaneMode(false);
  writeFileSync(path.join(EVIDENCE, 'logcat.txt'), adb('logcat', '-d', '-t', '5000'));
  report(shell('logcat', '-d', '-s', 'ReactNativeJS:W', 'AndroidRuntime:E').split('\n').slice(-40).join('\n# '));
});

/** A barra dos três botões do Android fica de lado com o celular deitado. */
const SYSTEM_BUTTONS_DP = 48;

/** Da tela ou pergunta aberta até o fim dela: o que sai para os lados e o que se toca com menos de 48 dp. */
async function measureScreen(isLandscape) {
  const scale = pixelsPerDp();
  const limit = displayWidth() - (isLandscape ? SYSTEM_BUTTONS_DP * scale : 0);
  const problems = new Set();
  const sizes = new Map();
  let previous = '';
  // Duas vezes, porque o emulador lento às vezes perde um arrasto.
  let repeated = 0;
  for (let step = 0; repeated < 2; step += 1) {
    assert.ok(step < 150, 'a tela não acaba');
    const screen = await until('a tela à vista', (elements) => elements.some(({ names }) => names.length > 0));
    const picture = readPicture();
    repeated = picture === previous ? repeated + 1 : 0;
    previous = picture;
    for (const { names, isTouchable, isField, left, top, right, bottom, package: owner } of screen) {
      if (!names.length || owner !== PACKAGE) continue;
      if (left < 0 || right > limit) problems.add(`${names[0]} sai da tela: ${left} a ${right}, de ${limit}`);
      if (!isTouchable && !isField) continue;
      // Cortado pela borda, o mesmo alvo aparece mais baixo: vale a maior medida.
      const [width, height] = sizes.get(names[0]) ?? [0, 0];
      sizes.set(names[0], [Math.max(width, (right - left) / scale), Math.max(height, (bottom - top) / scale)]);
    }
    scrollDown();
    await sleep(500);
  }
  // Meio dp de folga: o Android arredonda para pixels inteiros.
  const SMALLEST = 47.5;
  for (const [name, [width, height]] of sizes) {
    if (Math.min(width, height) >= SMALLEST) continue;
    // Pode ter passado cortado pela borda em todas as leituras: procura de novo, devagar.
    const isBigEnough = (element) => element.names[0] === name && Math.min(element.right - element.left, element.bottom - element.top) / scale >= SMALLEST;
    await searchSlowly(`${name} inteiro à vista`, (screen) => screen.some(isBigEnough)).catch(() =>
      problems.add(`${name} tem ${width.toFixed(1)} × ${height.toFixed(1)} dp`),
    );
  }
  assert.ok(sizes.size > 0, 'toda tela tem algo que se toca');
  return [...problems];
}

/** Janelas do app. Cada pergunta é uma a mais: o título dela pode ser igual ao do botão que a abriu. */
const countWindows = () => (shell('dumpsys', 'window', 'windows').match(new RegExp(`^ *Window #\\d+ Window\\{[^}]*${PACKAGE.replaceAll('.', '\\.')}`, 'gm')) ?? []).length;

/** Volta ao alto da tela. Pela margem, onde não há botão: o Android 10, lento, às vezes lê um arremesso como toque. */
async function goToTop() {
  for (let count = 0; count < 4; count += 1) fling(-1, 4 * pixelsPerDp());
  await sleep(800);
}

const SHAPES = {
  'em pé': { isLandscape: false, fontScale: '2.0', theme: 'escuro' },
  deitado: { isLandscape: true, fontScale: '2.0', theme: 'claro' },
};

/** Tela de 360 dp na menor medida. */
async function withShape({ fontScale, theme }, run) {
  try {
    shell('wm', 'size', '720x1520');
    shell('wm', 'density', '320');
    shell('settings', 'put', 'system', 'font_scale', fontScale);
    setSystemTheme(theme);
    await run();
  } finally {
    await setLandscape(false);
    shell('wm', 'size', 'reset');
    shell('wm', 'density', 'reset');
    shell('settings', 'put', 'system', 'font_scale', '1.0');
    setSystemTheme('claro');
  }
}

/** O app e o servidor como na primeira vez. */
async function startOver(isLandscape = false) {
  await fetch(DATABASE.replace('/v1/', '/emulator/v1/'), { method: 'DELETE' });
  shell('pm', 'clear', PACKAGE);
  openApp();
  await until('a entrada', shows(SIGN_IN), { timeout: 120_000 });
  await setLandscape(isLandscape);
}

const TODAY = () => shell('date', '+%Y-%m-%d').trim();
const LATE_SLOT = '23:59';
/** Hoje aberta, pelo alto, numa tarefa nova. */
async function openToday(isLandscape) {
  closeApp();
  openApp();
  await until('Hoje', shows(HOME), { timeout: 90_000 });
  await setLandscape(isLandscape);
}

/** Troca de aba e espera o título dela, no alto: o nome também está no botão, embaixo. */
const openTab = (name) => tap(name, (screen) => {
  const named = pick(screen, name);
  return named.some(({ top }) => top < Math.max(...named.map(({ bottom }) => bottom)) / 2);
});

// No GitHub, cada formato roda num emulador: os dois juntos levam quase uma hora.
const chosen = process.env.E2E_SHAPE;
if (chosen) assert.ok(SHAPES[chosen], `formato desconhecido: ${chosen}`);
for (const [shape, options] of Object.entries(SHAPES).filter(([name]) => !chosen || name === chosen)) {
  test(`${shape}, com a letra no máximo: todas as telas e perguntas cabem, e o que se toca tem 48 dp`, () =>
    withShape(options, async () => {
      const found = [];
      const measured = new Set();
      /** `name` é o arquivo da tela em `app/`, ou o título da pergunta. */
      async function measure(name) {
        await sleep(1200);
        const file = `${options.isLandscape ? 'deitado' : 'em-pe'}-${name.replace(/[^\p{L}\d]+/gu, '-')}`;
        capture(`${file}-topo`);
        for (const problem of await measureScreen(options.isLandscape)) {
          found.push(`${name}: ${problem}`);
          report(`problema: ${found.at(-1)}`);
        }
        capture(`${file}-fim`);
        measured.add(name);
        report(`medida: ${name}`);
      }
      /** Abre a pergunta, mede e desiste dela. */
      async function measureQuestion(title, opener, prepare = async () => undefined) {
        await goToTop();
        await find(opener);
        const before = countWindows();
        await tap(opener, (screen) => shows(title)(screen) && countWindows() > before);
        await prepare();
        await measure(title);
        shell('input', 'keyevent', KEYCODE_BACK);
        await until('a pergunta fecha', (screen) => screen.length > 0 && countWindows() === before);
      }
      /** Procura do alto até o fim da tela, e toca. Sem `isDone`, até o botão dar lugar a outra coisa. */
      async function findAndTap(label, isDone = isGone(label)) {
        await goToTop();
        await find(label);
        await tap(label, isDone);
      }

      await startOver(options.isLandscape);
      await measure('(auth)/sign-in');
      openLink(`${SCHEME}:///privacy`);
      await until('a política', shows('Política de privacidade'));
      await measure('privacy');
      openLink(`${SCHEME}:///nao-existe`);
      await until('a página que não existe', shows('Página não encontrada'));
      await measure('+not-found');
      await findAndTap('Ir para o início', shows(SIGN_IN));
      await failRealSignIn();
      await tap(SIGN_IN, shows(/^Sua autorização/));
      await measure('consent');
      await measureQuestion('Sair sem autorizar?', 'Não autorizo');
      await goToTop();
      await find(CONSENT);
      await mark(CONSENT);
      await findAndTap('Continuar', shows('Como funciona'));
      await measure('onboarding');
      await findAndTap('Começar', shows(HOME));

      await seedMedication('C', 'RemedioC');
      await seedSchedule('C', 2, ['00:00', LATE_SLOT]);
      await seedMedication('D', 'RemedioD');
      await seedSchedule('D', 2, ['12:00']);
      // Com o convite dos lembretes e as doses.
      await until('o remédio', shows('Ligar lembretes'), { act: scrollDown });
      await goToTop();
      await measure('(app)/(tabs)/index');
      await measureQuestion('Registrar antes do horário?', `Tomei, RemedioC, ${LATE_SLOT}`);
      await measureQuestion('Quando você tomou?', 'Tomei, RemedioC, 00:00', () => tap('Outro horário', shows(/^A que horas/)));
      await findAndTap('Pular, RemedioC, 00:00');
      await tap('Corrigir, RemedioC, 00:00', shows('Corrigir registro'));
      await find('Tomada');
      await mark('Tomada');
      await goToTop();
      await measure('(app)/dose/[id]');
      await measureQuestion('Apagar este registro?', 'Apagar registro');

      openLink(`${SCHEME}:///slot/${TODAY()}/2359`);
      await until('as doses do horário', shows('Doses do horário'));
      await until('a dose', shows(`Tomei, RemedioC, ${LATE_SLOT}`), { act: scrollDown });
      await goToTop();
      await measure('(app)/slot/[day]/[time]');
      openLink(`${SCHEME}:///history/${TODAY()}`);
      await until('as doses do dia', shows('Doses do dia'));
      await until('a dose', shows(`Tomei, RemedioC, ${LATE_SLOT}`), { act: scrollDown });
      await goToTop();
      await measure('(app)/history/[day]');

      await openToday(options.isLandscape);
      await openTab('Histórico');
      // Até o fim: o botão de buscar mais dias aparece e some enquanto a lista ainda cresce.
      await until('todos os dias', shows('Não há dias mais antigos.'), { act: scrollDown });
      await goToTop();
      await measure('(app)/(tabs)/history');
      await measureQuestion('Filtrar por remédio', /^Filtrar por remédio\./);

      await openTab('Remédios');
      await until('os remédios', shows('Mudar, RemedioC'), { act: scrollDown });
      await goToTop();
      await measure('(app)/(tabs)/medications');
      await findAndTap('Cadastrar remédio', shows('Novo remédio'));
      await find('Em horários fixos');
      await mark('Em horários fixos');
      await find('Só em alguns dias');
      await mark('Só em alguns dias');
      await goToTop();
      await measure('(app)/medications/new');
      shell('input', 'keyevent', KEYCODE_BACK);
      await findAndTap('Mudar, RemedioC');
      await measure('(app)/medications/[id]');
      await measureQuestion('Encerrar o uso de RemedioC?', 'Encerrar uso');
      await measureQuestion('Apagar RemedioC?', 'Apagar remédio');

      await openToday(options.isLandscape);
      await openTab('Ajustes');
      await measure('(app)/(tabs)/settings');
      await measureQuestion('Exportar o histórico', 'Exportar o histórico', () => mark('Escolher os dias'));
      await findAndTap('Rever como funciona', shows('Como funciona'));
      await measure('(app)/how-it-works');
      await findAndTap('Voltar', shows('Ajustes'));
      await measureQuestion('Excluir a conta para sempre?', 'Excluir minha conta');

      // Com algo por enviar, sair pergunta.
      setAirplaneMode(true);
      try {
        await openToday(options.isLandscape);
        await findAndTap('Pular, RemedioD, 12:00');
        await openTab('Ajustes');
        await measureQuestion('Há registros não enviados', 'Sair da conta');
      } finally {
        setAirplaneMode(false);
      }

      // Outro aparelho começou a excluir a conta.
      await openToday(options.isLandscape);
      const doses = `users/${await readUid()}/doses`;
      for (let wait = 0; (await countOnServer(doses)) < 2; wait += 1) {
        assert.ok(wait < 120, 'a dose registrada sem internet deveria subir');
        await sleep(1000);
      }
      const marked = await fetch(`${DATABASE}/accountDeletions/${await readUid()}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{"fields":{}}' });
      assert.ok(marked.ok);
      await until('a exclusão pela metade', shows('A exclusão da conta não terminou'), { timeout: 90_000 });
      await measure('delete-account');
      await findAndTap('Sair da conta', shows(/^Você saiu da conta\./));

      assert.deepEqual(found, []);
      // Tela nova sem medida reprova aqui. As duas de teste só existem neste APK.
      const routes = readdirSync('app', { recursive: true })
        .filter((file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'))
        .map((file) => file.slice(0, -'.tsx'.length));
      assert.ok(routes.length > 10);
      assert.deepEqual(routes.filter((route) => !measured.has(route)), [], 'toda tela é medida');
    }));
}

test('girar o celular no meio do cadastro não perde o que foi escrito, e o teclado deitado não cobre o campo', async () => {
  const field = (label) => (screen) => pick(screen, label).find(({ isField }) => isField);
  const has = (label, value) => (screen) => field(label)(screen)?.names.includes(value) === true;
  await startOver();
  await failRealSignIn();
  await tap(SIGN_IN, shows(CONSENT));
  await mark(CONSENT);
  await tap('Continuar', shows('Como funciona'));
  await tap('Começar', shows(HOME));
  await tap('Remédios', (screen) => shows('Cadastrar remédio')(screen) && isGone(HOME)(screen));
  await tap('Cadastrar remédio', shows('Novo remédio'));
  await focus('Nome do remédio');
  shell('input', 'text', 'RemedioA');
  await until('o nome digitado', has('Nome do remédio', 'RemedioA'));
  shell('input', 'keyevent', KEYCODE_BACK);
  await until('o teclado fecha', () => keyboardTop() === null);
  try {
    await setLandscape(true);
    capture('girar-deitado');
    await until('o nome continua', has('Nome do remédio', 'RemedioA'), { act: scrollUp });
    await focus('Quantidade');
    await sleep(1500);
    capture('girar-teclado');
    const top = keyboardTop();
    const { bottom } = field('Quantidade')(await until('o campo à vista', (screen) => field('Quantidade')(screen)?.isFocused));
    assert.ok(bottom <= top, `o campo vai até ${bottom}, e o teclado começa em ${top}`);
    shell('input', 'text', '5ml');
    await until('a quantidade digitada', has('Quantidade', '5ml'));
    shell('input', 'keyevent', KEYCODE_BACK);
    await until('o teclado fecha', () => keyboardTop() === null);
  } finally {
    await setLandscape(false);
  }
  await until('os dois continuam', (screen) => has('Nome do remédio', 'RemedioA')(screen) && has('Quantidade', '5ml')(screen), { act: scrollUp });
  capture('girar-de-volta');
});

test('o app não parou de responder em nenhum momento', () => {
  assert.deepEqual(notRespondingReports().filter((text) => text.startsWith('med-tracker')), []);
  assert.doesNotMatch(shell('logcat', '-d', '-b', 'crash'), new RegExp(PACKAGE.replaceAll('.', '\\.')));
});
