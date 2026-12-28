// Abre a versão Web no Chromium, contra o emulador de login. Uso: ver README.md.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');

const PROJECT = 'demo-med-tracker';
const AUTH_EMULATOR = 'http://127.0.0.1:9099/**';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

let output;
let server;
let origin;
let browser;

function exportApp() {
  // Nada do ambiente da máquina entra no pacote: só estes valores de mentira.
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('EXPO_PUBLIC_'));
  const env = {
    ...Object.fromEntries(inherited),
    EXPO_NO_DOTENV: '1',
    EXPO_NO_TELEMETRY: '1',
    EXPO_OFFLINE: '1',
    EXPO_OVERRIDE_METRO_CONFIG: path.resolve('tools/emulators/metro.config.js'),
    EXPO_PUBLIC_FIREBASE_API_KEY: 'fixture-api-key',
    EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN: `${PROJECT}.invalid`,
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: PROJECT,
    EXPO_PUBLIC_FIREBASE_APP_ID: '1:1234567890:web:0000000000000000',
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '1234567890-fixture.apps.googleusercontent.com',
  };
  const args = ['node_modules/expo/bin/cli', 'export', '-p', 'web', '--output-dir', output];
  const result = spawnSync(process.execPath, args, { env, stdio: ['ignore', 'ignore', 'inherit'] });
  assert.equal(result.status, 0, 'a versão Web deve ser gerada');
}

async function serveApp() {
  server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    // Rota do app, sem extensão: a página é sempre a mesma.
    const file = path.join(output, path.extname(pathname) ? pathname : 'index.html');
    try {
      const content = await readFile(file);
      response.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST, 'rode com `npm run test:e2e:web`, que liga o emulador');
  output = mkdtempSync(path.join(tmpdir(), 'e2e-web-'));
  exportApp();
  await serveApp();
  // Nenhum outro endereço existe para este navegador.
  browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
});

after(async () => {
  await browser?.close();
  server?.close();
  if (output) rmSync(output, { recursive: true, force: true });
});

const signIn = (page) => page.getByRole('button', { name: 'Entrar com o Google' });
const home = (page) => page.getByRole('heading', { name: 'App em construção' });

/** Navegador novo, sem nada guardado. No fim, nenhum erro e nenhum pedido para fora do computador. */
async function withPage(run) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'pt-BR' });
  const problems = [];
  context.on('request', (request) => {
    const { protocol, hostname, origin: address } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== '127.0.0.1') problems.push(`pedido para ${address}`);
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(error.message));
  try {
    await page.goto(origin);
    await run({ context, page });
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
}

test('sem internet, entrar diz que falta conexão; com ela, a conta continua depois de fechar', () =>
  withPage(async ({ context, page }) => {
    await signIn(page).waitFor();
    await context.setOffline(true);
    await signIn(page).click();
    await page.getByRole('alert').getByText('Sem conexão com a internet. Verifique a rede e tente de novo.').waitFor();
    assert.equal(await signIn(page).isEnabled(), true);

    await context.setOffline(false);
    await signIn(page).click();
    await home(page).waitFor();

    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(`${origin}/sign-in`);
    await home(reopened).waitFor();
    assert.equal(await signIn(reopened).count(), 0);
  }));

test('com o servidor de login fora do ar ou mudo, o app abre em até 10 s na mesma conta', () =>
  withPage(async ({ context, page }) => {
    await signIn(page).click();
    await home(page).waitFor();

    const servers = {
      'fora do ar': (route) => route.abort('internetdisconnected'),
      // Aceita o pedido e nunca responde, como com sinal fraco.
      mudo: () => undefined,
    };
    for (const [state, answer] of Object.entries(servers)) {
      let requests = 0;
      await context.route(AUTH_EMULATOR, (route) => {
        requests += 1;
        return answer(route);
      });
      const start = Date.now();
      await page.reload();
      await home(page).waitFor({ timeout: 10_000 });
      process.stdout.write(`# servidor ${state}: abriu em ${((Date.now() - start) / 1000).toFixed(1)} s\n`);
      assert.ok(requests > 0, 'o app deve ter tentado conferir a conta');
      await context.unroute(AUTH_EMULATOR);
    }
  }));
