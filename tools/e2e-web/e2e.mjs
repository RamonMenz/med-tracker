// Abre a versão Web no Chromium, contra os emuladores de login e do banco. Uso: ver README.md.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');

const PROJECT = 'demo-med-tracker';
const AUTH_EMULATOR = 'http://127.0.0.1:9099/**';
const DATABASE = 'http://127.0.0.1:8080';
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
const consent = (page) => page.getByRole('checkbox', { name: /^Autorizo/ });
const next = (page) => page.getByRole('button', { name: 'Continuar' });
const start = (page) => page.getByRole('button', { name: 'Começar' });
const tab = (page, name) => page.getByRole('tab', { name });
const settings = (page) => tab(page, 'Ajustes');
const leave = (page) => page.getByRole('button', { name: 'Sair da conta' });
const erase = (page) => page.getByRole('button', { name: 'Excluir minha conta' });
const eraseForever = (page) => page.getByRole('button', { name: 'Excluir para sempre' });
const keepErasing = (page) => page.getByRole('button', { name: 'Continuar a exclusão' });
const erasedNotice = (page) => page.getByRole('alert').getByText(/^Conta excluída\./);
const home = (page) => page.getByRole('heading', { name: 'Hoje' });

/** Documentos de uma coleção, lidos sem passar pelas rules. */
async function readCollection(collection) {
  const response = await fetch(`${DATABASE}/v1/projects/${PROJECT}/databases/(default)/documents/${collection}`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return (await response.json()).documents ?? [];
}

const medications = (page) => tab(page, 'Remédios');
const addNew = (page) => page.getByRole('button', { name: 'Cadastrar remédio' });
const saveForm = (page) => page.getByRole('button', { name: 'Salvar' });
const back = (page) => page.getByRole('button', { name: 'Voltar' });
const option = (page, name, role = 'radio') => page.getByRole(role, { name, exact: true });
const card = (page, name) => page.getByRole('heading', { name, exact: true }).locator('../..');

async function fillBasics(page, name, doseLabel) {
  await page.getByLabel('Nome do remédio').fill(name);
  await page.getByLabel('Quantidade').fill(doseLabel);
}

/** Do início do app até a lista com o remédio, e de volta. */
async function register(page, name) {
  await medications(page).click();
  await addNew(page).click();
  await fillBasics(page, name, '1 comprimido');
  await option(page, 'Se necessário').click();
  await saveForm(page).click();
  await card(page, name).waitFor();
  await tab(page, 'Hoje').click();
  await home(page).waitFor();
}

const readUserIds = async () => (await readCollection('users')).map(({ name }) => name.split('/').at(-1));
const readMedications = async (uid) =>
  (await readCollection(`users/${uid}/medications`)).map(({ fields }) => fields.name.stringValue).sort().join();

/** O que o banco tem da conta, coleção por coleção. */
async function readAccount(uid) {
  const found = [];
  for (const name of ['doses', 'schedules', 'medications']) {
    if ((await readCollection(`users/${uid}/${name}`)).length > 0) found.push(name);
  }
  if ((await readUserIds()).includes(uid)) found.push('users');
  return found;
}

const readMarkedIds = async () => (await readCollection('accountDeletions')).map(({ name }) => name.split('/').at(-1));

/** Contas de acesso no emulador de login. */
async function readSignInIds() {
  const response = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: '{}',
  });
  return ((await response.json()).userInfo ?? []).map(({ localId }) => localId);
}

/** Grava por fora das rules. */
async function seed(uid, collection, id, fields) {
  const response = await fetch(`${DATABASE}/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}/${collection}?documentId=${id}`, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  assert.ok(response.ok);
}

/** O app ainda não registra doses: esta existe para haver o que apagar. */
const seedDose = (uid) => seed(uid, 'doses', 'dose', { teste: { booleanValue: true } });

/** Doses de um remédio, em lotes. Só o que a exclusão procura. */
async function seedDoses(uid, medicationId, count) {
  const parent = `projects/${PROJECT}/databases/(default)/documents`;
  for (let start = 0; start < count; start += 500) {
    const writes = Array.from({ length: Math.min(500, count - start) }, (_, index) => ({
      update: { name: `${parent}/users/${uid}/doses/${medicationId}-${start + index}`, fields: { medicationId: { stringValue: medicationId } } },
    }));
    const response = await fetch(`${DATABASE}/v1/${parent}:commit`, {
      method: 'POST',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes }),
    });
    assert.ok(response.ok);
  }
}

/** Remédio em uso há `daysAgo` dias, todos os dias. */
async function seedMedication(uid, id, name, doseLabel, times, kind = 'fixed', daysAgo = 10) {
  const longAgo = { timestampValue: new Date(Date.now() - daysAgo * 86_400_000).toISOString() };
  const text = (value) => ({ stringValue: value });
  const none = { nullValue: null };
  await seed(uid, 'medications', id, { name: text(name), note: none, status: text('active'), createdAt: longAgo, updatedAt: longAgo });
  await seed(uid, 'schedules', `agenda-${id}`, {
    medicationId: text(id), kind: text(kind), doseLabel: text(doseLabel), times: { arrayValue: { values: times.map(text) } }, weekdays: none,
    intervalHours: none, effectiveFrom: text(`${dayFromNow(-daysAgo).iso}T00:00`), endDate: none, createdAt: longAgo,
  });
}

/** Perfil gravado para a conta de teste. */
async function readProfile() {
  const documents = await readCollection('users');
  assert.ok(documents.length <= 1, 'só existe uma conta de teste');
  return documents[0]?.fields ?? null;
}

/** Cada teste começa com a conta nova. */
async function clearDatabase() {
  await fetch(`${DATABASE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
}

/** Da tela de entrada até o app, como na primeira vez. */
async function enter(page) {
  await signIn(page).click();
  await consent(page).click();
  await next(page).click();
  await start(page).click();
  await home(page).waitFor();
}

async function waitUntil(description, isDone, timeout = 15_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await isDone()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.fail(`tempo esgotado: ${description}`);
}

/** Tudo o que o navegador guarda deste site, fora os arquivos do app: bancos e armazenamento, num texto só. */
const savedData = (page) =>
  page.evaluate(async () => {
    const result = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const saved = [Object.entries(localStorage), Object.entries(sessionStorage)];
    for (const { name } of await indexedDB.databases()) {
      const database = await result(indexedDB.open(name));
      for (const store of database.objectStoreNames) {
        const content = database.transaction(store).objectStore(store);
        saved.push([name, store, await result(content.getAllKeys()), await result(content.getAll())]);
      }
      database.close();
    }
    return JSON.stringify(saved);
  });

/** Endereços que o navegador guardou para abrir sem internet. */
const savedFiles = (page) =>
  page.evaluate(async () => {
    const files = [];
    for (const name of await caches.keys()) {
      for (const { url } of await (await caches.open(name)).keys()) files.push(new URL(url).pathname);
    }
    return files.sort();
  });

/** Navegador novo, sem nada guardado. No fim, nenhum erro e nenhum pedido para fora do computador. */
async function withPage(run, options = {}) {
  await clearDatabase();
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'pt-BR', ...options });
  const problems = [];
  context.on('request', (request) => {
    const { protocol, hostname, origin: address, pathname } = new URL(request.url());
    // Quando a conexão cai, o SDK do Firestore pede esta imagem vazia para saber se há internet. Não leva dado.
    if (address + pathname === 'https://www.google.com/images/cleardot.gif') return;
    if (protocol.startsWith('http') && hostname !== '127.0.0.1') problems.push(`pedido para ${address}`);
  });
  // Ao falhar, o SDK do Firebase escreveria no console o pedido inteiro, com os dados da pessoa.
  context.on('console', (message) => {
    if (/firebase|documents\//i.test(message.text())) problems.push(`console: ${message.text()}`);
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
    await enter(page);

    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(`${origin}/sign-in`);
    await home(reopened).waitFor();
    assert.equal(await signIn(reopened).count(), 0);
  }));

test('nada abre antes da autorização, que fica gravada com a hora do servidor', () =>
  withPage(async ({ context, page }) => {
    await page.goto(`${origin}/privacy`);
    await page.getByRole('heading', { name: 'Política de privacidade' }).waitFor();
    await page.getByRole('button', { name: 'Voltar' }).click();
    await signIn(page).click();
    await consent(page).waitFor();

    for (const address of ['/', '/onboarding', '/sign-in', '/consent']) {
      await page.goto(origin + address);
      await consent(page).waitFor();
      assert.equal(await home(page).count() + (await start(page).count()), 0, address);
    }
    assert.equal(await consent(page).isChecked(), false);
    assert.equal(await next(page).isEnabled(), false);
    assert.equal(await readProfile(), null, 'nada é gravado antes do aceite');

    await consent(page).click();
    await context.setOffline(true);
    await next(page).click();
    await page.getByRole('alert').getByText('O servidor não respondeu. Verifique a conexão e tente de novo.').waitFor();
    await context.setOffline(false);
    assert.equal(await readProfile(), null, 'o aceite sem rede não fica na fila');

    const before = Date.now();
    await next(page).click();
    await page.getByText(/não tocam nesta versão Web/).waitFor();
    const { createdAt, updatedAt, privacyConsent, ...others } = await readProfile();
    assert.deepEqual(others, {});
    assert.match(privacyConsent.mapValue.fields.version.stringValue, /^\d{4}-\d{2}-\d{2}$/);
    const { timestampValue } = privacyConsent.mapValue.fields.acceptedAt;
    assert.equal(timestampValue, createdAt.timestampValue);
    assert.equal(timestampValue, updatedAt.timestampValue);
    assert.ok(Math.abs(Date.parse(timestampValue) - before) < 30_000);

    await start(page).click();
    await home(page).waitFor();
  }));

test('sem resposta do banco ao entrar, o app diz isso em até 10 s e segue quando ele volta', () =>
  withPage(async ({ context, page }) => {
    await context.route(`${DATABASE}/**`, () => undefined);
    await signIn(page).click();
    await page.getByRole('heading', { name: 'O servidor não respondeu' }).waitFor({ timeout: 12_000 });
    await context.unrouteAll();
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await consent(page).waitFor();

    await page.getByRole('button', { name: 'Não autorizo' }).click();
    await page.getByRole('button', { name: 'Sair da conta' }).click();
    await signIn(page).waitFor();
    assert.equal(await readProfile(), null);
  }));

test('sair avisa do que não foi enviado e não deixa dado da conta no navegador, com duas abas', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const other = await context.newPage();
    await other.goto(origin);
    await home(other).waitFor();

    await register(page, 'Remédio enviado');
    await settings(page).click();
    const uid = (await readUserIds())[0];
    for (const text of ['Remédio enviado', uid, 'pessoa@example.com']) {
      await waitUntil(`${text} guardado no navegador`, async () => (await savedData(page)).includes(text));
    }
    await waitUntil('o remédio no banco', async () => (await readMedications(uid)) === 'Remédio enviado');

    await context.setOffline(true);
    await register(page, 'Remédio perdido');
    await settings(page).click();
    await leave(page).click();
    await page.getByText(/^Ainda não chegaram ao servidor: remédios e horários\./).waitFor();
    await page.getByRole('button', { name: 'Continuar no app' }).click();
    assert.ok((await savedData(page)).includes('Remédio perdido'));

    await leave(page).click();
    await page.getByRole('button', { name: 'Sair e perder' }).click();
    await signIn(page).waitFor();
    await signIn(other).waitFor();
    const traces = async () => {
      const data = await savedData(page);
      return ['Remédio', uid, 'pessoa@example.com', 'accepted-consent'].filter((text) => data.includes(text));
    };
    await waitUntil('nada da conta no navegador', async () => (await traces()).length === 0).catch(async () => {
      assert.deepEqual(await traces(), [], await savedData(page));
    });

    // As duas abas continuam funcionando, sem recarregar, e o que foi descartado não reaparece.
    await context.setOffline(false);
    await signIn(other).click();
    await home(other).waitFor();
    await settings(page).waitFor();
    await register(other, 'Remédio da volta');
    await waitUntil('o banco responde à outra aba', async () => (await readMedications(uid)).includes('Remédio da volta'));

    // Com tudo enviado, sai direto.
    await settings(other).click();
    await leave(other).click();
    await signIn(other).waitFor();
    await signIn(page).waitFor();
    await waitUntil('nada da conta no navegador, de novo', async () => (await traces()).length === 0);
    assert.equal(await readMedications(uid), 'Remédio da volta,Remédio enviado');
  }));

/** Dia daqui a `offset` dias, no relógio do computador: `AAAA-MM-DD` e como aparece na tela. */
function dayFromNow(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const [day, month, year] = [date.getDate(), date.getMonth() + 1, date.getFullYear()].map((part) => String(part).padStart(2, '0'));
  return { iso: `${year}-${month}-${day}`, shown: `${day}/${month}/${year}` };
}

/** Agendas gravadas, sem a parte que muda a cada execução. */
async function readSchedules(uid) {
  const plain = ({ stringValue, integerValue, arrayValue }) =>
    arrayValue ? (arrayValue.values ?? []).map(plain) : (stringValue ?? (integerValue === undefined ? null : Number(integerValue)));
  return (await readCollection(`users/${uid}/schedules`)).map(({ fields }) =>
    Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, plain(value)])),
  );
}

test('cadastrar remédios: horários e dias, a cada 8 horas, começo, fim e se necessário', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    const scheduleOf = async (doseLabel) => (await readSchedules(uid)).find((schedule) => schedule.doseLabel === doseLabel);
    await medications(page).click();
    await page.getByRole('main').getByText('Nenhum remédio cadastrado.').waitFor();

    // Vazio: nada vem preenchido, e nada é gravado.
    await addNew(page).click();
    for (const field of await page.getByRole('textbox').all()) assert.equal(await field.inputValue(), '');
    assert.equal(await page.getByRole('radiogroup', { name: 'Quando você toma' }).getByRole('radio', { checked: true }).count(), 0);
    await saveForm(page).click();
    for (const text of ['Informe o nome do remédio.', 'Informe a quantidade.', 'Escolha quando você toma.']) {
      await page.getByRole('alert').getByText(text, { exact: true }).waitFor();
    }
    await page.getByText('Nada foi salvo. Falta conferir: nome, quantidade e quando você toma.').waitFor();

    // Horários fixos, só em alguns dias, com o teclado.
    await fillBasics(page, 'Remédio A', '1 comprimido');
    await option(page, 'Em horários fixos').click();
    assert.equal(await page.getByLabel('Horário 1', { exact: true }).inputValue(), '');
    await saveForm(page).click();
    await page.getByText('Informe pelo menos um horário.').waitFor();
    await page.getByLabel('Horário 1', { exact: true }).fill('20:00');
    await page.getByRole('button', { name: 'Adicionar horário' }).click();
    await page.getByLabel('Horário 2', { exact: true }).fill('20:00');
    await option(page, 'Só em alguns dias').press('Space');
    for (const day of ['segunda', 'quarta', 'sexta']) await option(page, day, 'checkbox').press('Space');
    assert.equal(await option(page, 'quarta', 'checkbox').isChecked(), true);
    await saveForm(page).click();
    await page.getByText('Há dois horários iguais.').waitFor();
    assert.equal(await readMedications(uid), '', 'nada é gravado enquanto falta algo');
    await page.getByLabel('Horário 2', { exact: true }).fill('08:00');
    await saveForm(page).click();
    await card(page, 'Remédio A').getByText('Segunda, quarta e sexta: 08:00 e 20:00').waitFor();
    await card(page, 'Remédio A').getByText('Em uso', { exact: true }).waitFor();
    await waitUntil('a agenda no banco', async () => scheduleOf('1 comprimido'));
    const { times, weekdays, effectiveFrom } = await scheduleOf('1 comprimido');
    assert.deepEqual([times, weekdays], [['08:00', '20:00'], [2, 4, 6]]);
    assert.equal(effectiveFrom.slice(0, 10), dayFromNow(0).iso);

    // A cada 8 horas, começando depois e com fim. O formulário abre vazio de novo.
    await addNew(page).click();
    assert.equal(await page.getByLabel('Nome do remédio').inputValue(), '');
    await fillBasics(page, 'Remédio B', '5 ml');
    await option(page, 'A cada tantas horas').click();
    await option(page, '8 horas').click();
    await page.getByLabel('Primeiro horário').fill('06:00');
    await page.getByText('Horários: 06:00, 14:00 e 22:00, todos os dias.').waitFor();
    const [start, end] = [dayFromNow(3), dayFromNow(10)];
    await option(page, 'Em outro dia').click();
    await option(page, 'Tem um último dia').click();
    await saveForm(page).click();
    await page.getByText('Informe o dia em que começa.').waitFor();
    await page.getByText('Informe o último dia.').waitFor();
    await page.getByLabel('Primeiro dia', { exact: true }).fill(dayFromNow(-1).iso);
    await page.getByLabel('Último dia', { exact: true }).fill(end.iso);
    await saveForm(page).click();
    await page.getByText(/^O início não pode ser antes de hoje\./).waitFor();
    await page.getByLabel('Primeiro dia', { exact: true }).fill(start.iso);
    await saveForm(page).click();
    await card(page, 'Remédio B').getByText(`Começa em ${start.shown} e vai até ${end.shown}`).waitFor();
    await waitUntil('a segunda agenda no banco', async () => scheduleOf('5 ml'));
    const interval = await scheduleOf('5 ml');
    assert.deepEqual(
      [interval.kind, interval.times, interval.intervalHours, interval.effectiveFrom, interval.endDate],
      ['interval', ['06:00', '14:00', '22:00'], 8, `${start.iso}T00:00`, end.iso],
    );

    // O banco já tem o remédio B, mas o navegador pode ainda não saber: sem esperar, ele também ficaria pendente.
    const allSent = () => waitUntil('nada pendente', async () => (await page.getByText('Pendente de sincronização').count()) === 0, 60_000);
    await allSent();

    // Se necessário, sem internet: aparece na hora como pendente e sobe quando ela volta.
    await context.setOffline(true);
    await addNew(page).click();
    await fillBasics(page, 'Remédio C', '20 gotas');
    await option(page, 'Se necessário').click();
    await saveForm(page).click();
    await card(page, 'Remédio C').getByText('Se necessário, sem horário e sem lembrete').waitFor();
    await card(page, 'Remédio C').getByText('Pendente de sincronização').waitFor();
    await context.setOffline(false);
    await allSent();
    assert.deepEqual((await scheduleOf('20 gotas')).times, []);
    assert.equal(await readMedications(uid), 'Remédio A,Remédio B,Remédio C');
  }));

/** Um fuso em que agora é por volta do meio-dia: há doses que já passaram e doses que faltam, e o dia não vira no teste. */
function middayZone() {
  const offset = 12 - new Date().getUTCHours();
  // Nestes nomes o sinal é ao contrário.
  // O navegador chama `Etc/GMT+0` de `UTC`.
  return offset === 0 ? 'UTC' : `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`;
}

test('mudar, encerrar e retomar: a escolha entre agora e amanhã, dois remédios seguidos, sem internet e com zoom', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['08:00', '20:00']);
    await seedMedication(uid, 'B', 'Remédio B', '5 ml', ['07:00']);
    const versionsOf = async (id) => (await readSchedules(uid)).filter(({ medicationId }) => medicationId === id);
    const changing = (name) => page.getByRole('button', { name: `Mudar, ${name}` });
    const name = page.getByLabel('Nome do remédio');
    const time = (number) => page.getByLabel(`Horário ${number}`, { exact: true });
    const today = await page.evaluate(() => new Date().toLocaleDateString('sv'));
    const tomorrow = new Date(new Date(`${today}T00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
    const inBrazil = (day) => day.split('-').reverse().join('/');
    await medications(page).click();

    // Abrir o A, mexer, desistir pelo Voltar do navegador e abrir o B.
    await changing('Remédio A').click();
    assert.deepEqual([await name.inputValue(), await time(1).inputValue(), await time(2).inputValue()], ['Remédio A', '08:00', '20:00']);
    await name.fill('Trocado sem salvar');
    await page.goBack();
    await changing('Remédio B').click();
    assert.deepEqual([await name.inputValue(), await time(1).inputValue(), await time(2).count()], ['Remédio B', '07:00', 0]);
    await name.fill('Remédio B corrigido');
    await saveForm(page).click();
    await card(page, 'Remédio B corrigido').getByText('Todos os dias: 07:00').waitFor();
    await waitUntil('só o B muda', async () => (await readMedications(uid)) === 'Remédio A,Remédio B corrigido');
    assert.equal((await versionsOf('B')).length, 1, 'corrigir o nome não cria outra agenda');

    // Mais uma dose hoje: o app pergunta, com zoom de 200% também.
    await changing('Remédio A').click();
    await time(1).fill('22:00');
    await saveForm(page).click();
    const choices = page.getByRole('radiogroup', { name: 'Quando a mudança começa' });
    await choices.waitFor();
    assert.equal(await choices.getByRole('radio', { checked: true }).count(), 0);
    const [now, later] = [/^A partir de agora\. Hoje ainda: 20:00 e 22:00$/, /^A partir de amanhã\. Hoje ainda: 20:00$/].map((label) =>
      page.getByRole('radio', { name: label }),
    );
    await now.waitFor();
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    if (process.env.E2E_CAPTURES) await page.screenshot({ path: `${process.env.E2E_CAPTURES}/escolha-200.png`, fullPage: true });
    await page.setViewportSize({ width: 360, height: 740 });
    if (process.env.E2E_CAPTURES) {
      await choices.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.E2E_CAPTURES}/escolha.png` });
    }
    assert.equal((await versionsOf('A')).length, 1);
    await later.press('Space');
    await saveForm(page).click();
    await card(page, 'Remédio A').getByText('Todos os dias: 08:00 e 20:00', { exact: true }).waitFor();
    await card(page, 'Remédio A').getByText(`A partir de ${inBrazil(tomorrow)}: 1 comprimido. Todos os dias: 20:00 e 22:00`).waitFor();
    await waitUntil('a mudança de amanhã no banco', async () =>
      (await versionsOf('A')).some(({ effectiveFrom, times }) => effectiveFrom === `${tomorrow}T00:00` && times.join() === '20:00,22:00'),
    );
    const allSent = () => waitUntil('nada pendente', async () => (await page.getByText('Pendente de sincronização').count()) === 0, 60_000);
    await allSent();

    // Encerrar sem internet vale na hora, e o que estava marcado para amanhã cai junto.
    await context.setOffline(true);
    await changing('Remédio A').click();
    await page.getByRole('button', { name: 'Encerrar uso' }).click();
    const dialog = page.getByRole('dialog', { name: 'Encerrar o uso de Remédio A?' });
    if (process.env.E2E_CAPTURES) await page.waitForTimeout(500).then(() => page.screenshot({ path: `${process.env.E2E_CAPTURES}/encerrar.png` }));
    await dialog.getByRole('button', { name: 'Encerrar uso' }).click();
    await card(page, 'Remédio A').getByText('Uso encerrado').waitFor();
    await card(page, 'Remédio A').getByText('Pendente de sincronização').waitFor();
    // RF-38: a agenda do celular não muda daqui.
    const phoneNotice = page.getByRole('main').getByText('No celular, os lembretes só mudam quando você abrir o app nele.');
    await phoneNotice.waitFor();
    await page.getByRole('button', { name: 'Entendi' }).click();
    assert.equal(await phoneNotice.count(), 0);
    assert.equal(await card(page, 'Remédio A').getByText(/^A partir de/).count(), 0);
    await context.setOffline(false);
    await allSent();
    await waitUntil('o encerramento no banco', async () => (await versionsOf('A')).some(({ kind }) => kind === 'stopped'));
    await card(page, 'Remédio A').getByText('Uso encerrado').waitFor();
    if (process.env.E2E_CAPTURES) await page.screenshot({ path: `${process.env.E2E_CAPTURES}/lista.png`, fullPage: true });

    // Retomar, com a página aberta direto no endereço.
    await changing('Remédio A').click();
    await page.reload();
    await page.getByText('O uso deste remédio está encerrado.').waitFor();
    assert.equal(await page.getByLabel('Quantidade').count(), 0);
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await page.getByRole('button', { name: 'Retomar uso' }).click();
    assert.deepEqual([await time(1).inputValue(), await time(2).inputValue()], ['20:00', '22:00']);
    assert.deepEqual(await measureProblems(page), []);
    await page.setViewportSize({ width: 360, height: 740 });
    await option(page, 'Em outro dia').click();
    await page.getByLabel('Primeiro dia', { exact: true }).fill(tomorrow);
    await saveForm(page).click();
    await card(page, 'Remédio A').getByText(`Começa em ${inBrazil(tomorrow)}`).waitFor();
    await allSent();
    await waitUntil('quatro versões no banco', async () => (await versionsOf('A')).length === 4);
    const first = (await versionsOf('A')).find(({ effectiveFrom }) => effectiveFrom === `${dayFromNow(-10).iso}T00:00`);
    assert.deepEqual(first.times, ['08:00', '20:00'], 'a agenda antiga continua como era');

    // Apagado em outro aparelho: a tela diz.
    await page.goto(`${origin}/medications/nao-existe`);
    await page.getByText(/^Este remédio não está disponível\./).waitFor();
    await back(page).click();
    await card(page, 'Remédio A').waitFor();
  }, { timezoneId: middayZone() }));

test('Hoje: as doses por horário, as de ontem sem registro, sem internet, com zoom e na virada do dia', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    await enter(page);
    await page.getByText('Nenhum remédio cadastrado.').waitFor();
    await page.getByRole('button', { name: 'Cadastrar remédio' }).waitFor();
    const [uid] = await readUserIds();
    // O dia e o instante no fuso da página, que não é o deste computador.
    const [today, yesterday, tomorrow] = await page.evaluate(() =>
      [0, -1, 1].map((offset) => {
        const date = new Date();
        date.setDate(date.getDate() + offset);
        return date.toLocaleDateString('sv');
      }),
    );
    const instant = (day, time) => page.evaluate((moment) => new Date(moment).toISOString(), `${day}T${time}:00`);
    const longName = 'Remédio de nome bem comprido 0,5 mg/mL';
    async function seedTaken(day, slotTime, takenAt) {
      const text = (value) => ({ stringValue: value });
      const [scheduled, taken] = [await instant(day, slotTime), await instant(...takenAt)].map((value) => ({ timestampValue: value }));
      await seed(uid, 'doses', `A_${day}_${slotTime}`, {
        medicationId: text('A'), medicationName: text('Remédio A'), doseLabel: text('1 comprimido'), day: text(day), slotTime: text(slotTime),
        scheduledFor: scheduled, status: text('taken'), takenAt: taken, timeZone: text(timezoneId), note: { nullValue: null }, createdAt: taken, updatedAt: taken,
      });
    }
    await seedTaken(today, '08:00', [today, '08:10']);
    // A de ontem à noite, tomada depois da meia-noite, é de ontem (B-04).
    await seedTaken(yesterday, '23:50', [today, '00:10']);
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['08:00', '23:50']);
    await seedMedication(uid, 'B', longName, '20 gotas em meio copo de água', ['08:00']);
    await seedMedication(uid, 'C', 'Remédio C', '1 sachê', [], 'asNeeded');

    const slot = (time) => page.getByRole('heading', { name: time, exact: true }).locator('..');
    const inBrazil = (day) => day.split('-').reverse().join('/');
    const capture = async (name) => {
      if (process.env.E2E_CAPTURES) await page.screenshot({ path: `${process.env.E2E_CAPTURES}/${name}.png`, fullPage: true });
    };
    await slot('08:00').getByText('Tomada às 08:10', { exact: true }).waitFor();
    await slot('08:00').getByText('Sem registro', { exact: true }).waitFor();
    await slot('23:50').getByText('Prevista', { exact: true }).waitFor();
    // Os remédios chegam um a um: este é o último.
    await page.getByRole('heading', { name: 'Se necessário' }).waitFor();
    assert.deepEqual(await page.getByRole('heading').allTextContents(), ['Hoje', '08:00', '23:50', 'Se necessário']);
    await page.getByText('Ontem, 2 doses ficaram sem registro.').waitFor();
    await capture('hoje');
    assert.deepEqual(await measureProblems(page), []);
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await capture('hoje-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await capture('hoje-escuro');
    await page.emulateMedia({ colorScheme: 'light' });

    // SEG-10 e B-03: da última vez, o aparelho estava noutro fuso. O texto aparece até a pessoa responder.
    const moved = page.getByText(/^O fuso horário deste aparelho mudou\./);
    assert.equal(await moved.count(), 0);
    await page.evaluate(() => localStorage.setItem('known-time-zone', 'Pacific/Kiritimati'));
    await page.reload();
    await moved.waitFor();
    await capture('fuso');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await capture('fuso-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole('button', { name: 'Entendi' }).click();
    await moved.waitFor({ state: 'detached' });
    await page.reload();
    await slot('23:50').getByText('Prevista', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('known-time-zone')), timezoneId);
    assert.equal(await moved.count(), 0);

    // O dia de ontem, também aberto direto no endereço.
    await page.getByRole('button', { name: 'Ver as doses de ontem' }).click();
    await page.reload();
    await page.getByRole('heading', { name: 'Doses do dia' }).waitFor();
    await page.getByText(inBrazil(yesterday)).waitFor();
    await slot('23:50').getByText(`Tomada em ${inBrazil(today)} às 00:10`, { exact: true }).waitFor();
    await waitUntil('duas sem registro', async () => (await page.getByText('Sem registro', { exact: true }).count()) === 2);
    assert.deepEqual(await measureProblems(page), []);
    await capture('ontem');
    // Recarregada a página, "Voltar" leva ao Histórico, de onde os dias se abrem.
    await back(page).click();
    await page.getByRole('heading', { name: 'Histórico' }).waitFor();
    // A tela que a notificação abre no Android, aqui só pelo endereço.
    await page.goto(`${origin}/slot/${yesterday}/0800`);
    await page.getByRole('heading', { name: 'Doses do horário' }).waitFor();
    await page.getByText(`${inBrazil(yesterday)}, 08:00`).waitFor();
    await page.getByRole('button', { name: 'Tomei todos, 08:00' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: '23:50' }).count(), 0);
    assert.deepEqual(await measureProblems(page), []);
    await capture('horario');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await capture('horario-200');
    await page.setViewportSize({ width: 360, height: 740 });
    // A aba escondida continua na página, com os mesmos textos: daqui em diante, só Hoje.
    await page.goto(origin);
    await home(page).waitFor();

    // Meia-noite com o app aberto: só o relógio anda. A tela o consulta a cada 10 s.
    await page.clock.setFixedTime(new Date(await instant(tomorrow, '00:00')));
    await page.getByText(inBrazil(tomorrow)).waitFor({ timeout: 15_000 });
    await slot('23:50').getByText('Prevista', { exact: true }).waitFor();
    assert.equal(await page.getByText('Prevista', { exact: true }).count(), 3);
    await page.getByText('Ontem, 2 doses ficaram sem registro.').waitFor();
    await page.clock.setFixedTime(new Date(await instant(today, '12:00')));
    await page.getByText(inBrazil(today)).waitFor({ timeout: 15_000 });

    // SEG-04: uma vez na tela, abaixo das doses, e sem a tela afirmar mais nada.
    const doubt = 'Em dúvida sobre uma dose sem registro? Fale com seu médico ou farmacêutico, ou veja a bula.';
    assert.equal(await page.getByText(doubt, { exact: true }).count(), 1);

    // A internet cai com o app aberto: outro aparelho pode registrar a dose, e a tela deixa de afirmar que falta registro (SEG-08).
    await context.setOffline(true);
    await page.getByText('Sem registro neste aparelho', { exact: true }).waitFor({ timeout: 60_000 });
    assert.equal(await page.getByText('Sem registro', { exact: true }).count(), 0);
    await page.getByText(/^Mostrando o que está guardado neste aparelho\./).waitFor();
    await slot('08:00').getByText('Tomada às 08:10', { exact: true }).waitFor();
    await page.getByText(doubt, { exact: true }).waitFor();
    await context.setOffline(false);
    await page.getByText('Sem registro', { exact: true }).waitFor({ timeout: 60_000 });
    await waitUntil('o aviso some', async () => (await page.getByText(/^Mostrando o que está guardado/).count()) === 0);

    // Reaberto sem internet, o app mostra o que tem e não afirma que falta registro.
    await waitUntil('o app guardado no navegador', async () => (await savedFiles(page)).includes('/'), 30_000);
    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto(origin);
    await reopened.getByText('Sem registro neste aparelho', { exact: true }).waitFor();
    await reopened.getByText('Tomada às 08:10', { exact: true }).waitFor();
    await reopened.getByText(/^Mostrando o que está guardado neste aparelho\./).waitFor();
    assert.equal(await reopened.getByText('Sem registro', { exact: true }).count(), 0);
    assert.equal(await reopened.getByText(/^Ontem/).count(), 0);
    if (process.env.E2E_CAPTURES) await reopened.screenshot({ path: `${process.env.E2E_CAPTURES}/hoje-sem-rede.png`, fullPage: true });
  }, { timezoneId });
});

test('Histórico: os dias em partes até o começo, um registro antigo corrigido, sem internet e com zoom', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    const days = await page.evaluate(() =>
      Array.from({ length: 120 }, (_, offset) => {
        const date = new Date();
        date.setDate(date.getDate() - offset);
        return date.toLocaleDateString('sv');
      }),
    );
    const inBrazil = (day) => day.split('-').reverse().join('/');
    const text = (value) => ({ stringValue: value });
    async function seedRecord(id, medicationId, medicationName, daysAgo, slotTime, takenTime) {
      const at = async (time) => ({ timestampValue: await page.evaluate((moment) => new Date(moment).toISOString(), `${days[daysAgo]}T${time}:00`) });
      const taken = await at(takenTime);
      await seed(uid, 'doses', id, {
        medicationId: text(medicationId), medicationName: text(medicationName), doseLabel: text('1 comprimido'), day: text(days[daysAgo]),
        slotTime: slotTime ? text(slotTime) : { nullValue: null }, scheduledFor: slotTime ? await at(slotTime) : { nullValue: null },
        status: text('taken'), takenAt: taken, timeZone: text(timezoneId), note: { nullValue: null }, createdAt: taken, updatedAt: taken,
      });
    }
    await seedRecord(`A_${days[1]}_08:00`, 'A', 'Remédio de nome bem comprido 0,5 mg/mL', 1, '08:00', '08:40');
    await seedRecord('extra', 'C', 'Remédio C', 40, null, '15:05');
    // O dia corrigido pode ficar antes da primeira agenda.
    await seedRecord('antigo', 'C', 'Remédio C', 110, null, '07:15');
    await seedMedication(uid, 'A', 'Remédio de nome bem comprido 0,5 mg/mL', '1 comprimido', ['08:00'], 'fixed', 75);
    await seedMedication(uid, 'C', 'Remédio C', '1 comprimido', [], 'asNeeded', 75);

    const day = (daysAgo, target = page) => target.getByRole('button', { name: new RegExp(`^Abrir .*${inBrazil(days[daysAgo])}$`) });
    const card = (daysAgo, target = page) => day(daysAgo, target).locator('../..');
    const capture = async (name, target = page) => {
      if (process.env.E2E_CAPTURES) await target.screenshot({ path: `${process.env.E2E_CAPTURES}/${name}.png` });
    };
    /** Rola como quem lê, até aparecer. */
    async function scrollTo(target) {
      await page.mouse.move(180, 300);
      await waitUntil('rolar até lá', async () => {
        if (await target.isVisible()) return true;
        await page.mouse.wheel(0, 600);
        return false;
      }, 40_000);
    }

    await tab(page, 'Histórico').click();
    await card(1).getByText('Tomada às 08:40', { exact: true }).waitFor();
    await card(1).getByText('40 min depois do horário', { exact: true }).waitFor();
    await card(2).getByText('Sem registro', { exact: true }).waitFor();
    assert.deepEqual(await measureProblems(page), []);
    await capture('historico');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await capture('historico-200');
    await page.setViewportSize({ width: 360, height: 740 });

    // Quem usa o teclado não passa pelos botões das abas escondidas.
    for (let count = 0; count < 12; count += 1) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => document.activeElement.checkVisibility({ visibilityProperty: true })));
    }

    await scrollTo(day(40));
    await card(40).getByText('Se necessário: Remédio C, 1 comprimido', { exact: true }).waitFor();
    await day(40).click();
    await page.getByText(inBrazil(days[40])).filter({ visible: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Corrigir, Remédio C, Tomada às 15:05' }).click();
    await page.reload();
    await page.getByLabel('Observação (opcional)').fill('com enjoo');
    assert.deepEqual(await measureProblems(page), []);
    await saveForm(page).click();
    // Recarregada a página, não há para onde voltar: o app abre em Hoje.
    await home(page).waitFor();
    await tab(page, 'Histórico').click();
    await scrollTo(day(40));
    await card(40).getByText('Observação: com enjoo').waitFor();
    await day(40).click();
    await page.getByRole('heading', { name: 'Doses do dia' }).waitFor();
    assert.deepEqual(await measureProblems(page), []);
    await capture('dia-antigo');
    await back(page).click();
    // A lista continua onde estava.
    assert.ok(await day(40).isVisible());

    const end = page.getByText('Não há dias mais antigos.');
    await scrollTo(end);
    await card(110).getByText('Tomada às 07:15', { exact: true }).waitFor();
    assert.equal(await page.getByText(/incompleta/).count(), 0);
    await capture('historico-fim');

    await waitUntil('o app guardado no navegador', async () => (await savedFiles(page)).includes('/'), 30_000);
    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto(origin);
    await tab(reopened, 'Histórico').click();
    await reopened.getByText('O servidor ainda não respondeu. Esta lista pode estar incompleta.').waitFor();
    await card(1, reopened).getByText('Tomada às 08:40', { exact: true }).waitFor();
    await card(2, reopened).getByText('Sem registro neste aparelho', { exact: true }).waitFor();
    assert.equal(await reopened.getByText('Sem registro', { exact: true }).count(), 0);
    await capture('historico-sem-rede', reopened);
    await context.setOffline(false);
    await waitUntil('o aviso some', async () => (await reopened.getByText(/incompleta/).count()) === 0, 60_000);
  }, { timezoneId });
});

test('Histórico de um remédio encerrado: só as doses dele, com zoom, pelo teclado e sem internet', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    const longName = 'Remédio de nome bem comprido 0,5 mg/mL';
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['08:00'], 'fixed', 75);
    await seedMedication(uid, 'B', longName, '20 gotas em meio copo de água', ['09:00'], 'fixed', 75);
    const text = (value) => ({ stringValue: value });
    const none = { nullValue: null };
    await seed(uid, 'schedules', 'fim-B', {
      medicationId: text('B'), kind: text('stopped'), doseLabel: text('20 gotas em meio copo de água'), times: { arrayValue: { values: [] } }, weekdays: none,
      intervalHours: none, effectiveFrom: text(`${dayFromNow(-40).iso}T00:00`), endDate: none, createdAt: { timestampValue: new Date(Date.now() - 40 * 86_400_000).toISOString() },
    });
    const capture = async (name) => {
      if (process.env.E2E_CAPTURES) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${process.env.E2E_CAPTURES}/${name}.png` }));
    };
    const filter = page.getByRole('button', { name: /^Filtrar por remédio\. / });
    const linesOf = (name) => page.getByText(new RegExp(`^\\d\\d:\\d\\d: ${name}`)).filter({ visible: true });

    await tab(page, 'Histórico').click();
    await linesOf('Remédio A').first().waitFor();
    assert.equal(await linesOf(longName).count(), 0);
    await filter.click();
    await page.getByRole('dialog', { name: 'Filtrar por remédio' }).waitFor();
    await capture('filtro');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page, '[role="dialog"]'), []);
    await capture('filtro-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole('radio', { name: `${longName}. 20 gotas em meio copo de água. Uso encerrado` }).click();

    // A primeira dose dele à vista é a do último dia de uso, de mais de um mês atrás.
    await linesOf(longName).first().waitFor();
    assert.equal(await linesOf('Remédio A').count(), 0);
    const [year, month, date] = dayFromNow(-41).iso.split('-');
    assert.match(await page.getByRole('button', { name: /^Abrir / }).first().getAttribute('aria-label'), new RegExp(`${date}/${month}/${year}$`));
    assert.deepEqual(await measureProblems(page), []);
    await capture('filtrado');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await page.setViewportSize({ width: 360, height: 740 });

    // Sem internet, voltar a mostrar todos, pelo teclado.
    await context.setOffline(true);
    await filter.focus();
    await page.keyboard.press('Enter');
    await option(page, 'Todos os remédios').focus();
    await page.keyboard.press('Space');
    await linesOf('Remédio A').first().waitFor();
    await page.getByText('O servidor ainda não respondeu. Esta lista pode estar incompleta.').waitFor();
    await context.setOffline(false);
  }));

test('exportar: os dias escolhidos inteiros, tudo, e sem internet só depois do aviso, com zoom e pelo teclado', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    const days = await page.evaluate(() =>
      Array.from({ length: 80 }, (_, offset) => {
        const date = new Date();
        date.setDate(date.getDate() - offset);
        return date.toLocaleDateString('sv');
      }),
    );
    const inBrazil = (day) => day.split('-').reverse().join('/');
    await seedMedication(uid, 'A', '=1+1 ação', '1/2', ['00:05', '23:55'], 'fixed', 75);
    await seedMedication(uid, 'C', 'Remédio C', '1 comprimido', [], 'asNeeded', 75);
    const text = (value) => ({ stringValue: value });
    const taken = { timestampValue: await page.evaluate((moment) => new Date(moment).toISOString(), `${days[40]}T15:05:00`) };
    await seed(uid, 'doses', 'extra', {
      medicationId: text('C'), medicationName: text('Remédio C'), doseLabel: text('1 comprimido'), day: text(days[40]), slotTime: { nullValue: null },
      scheduledFor: { nullValue: null }, status: text('taken'), takenAt: taken, timeZone: text(timezoneId), note: text('dor; de "cabeça"'), createdAt: taken, updatedAt: taken,
    });

    const act = (name) => page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog');
    const capture = async (name) => {
      if (process.env.E2E_CAPTURES) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${process.env.E2E_CAPTURES}/${name}.png` }));
    };
    /** Toca e devolve o arquivo que o navegador baixou. */
    async function download(run) {
      const [file] = await Promise.all([page.waitForEvent('download'), run()]);
      const bytes = await readFile(await file.path());
      if (process.env.E2E_CAPTURES) await file.saveAs(`${process.env.E2E_CAPTURES}/${file.suggestedFilename()}`);
      assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
      return { name: file.suggestedFilename(), lines: bytes.toString('utf8').slice(1).split('\r\n') };
    }

    await settings(page).click();
    await page.getByText(`Você entrou como`).first().waitFor();
    assert.deepEqual(await measureProblems(page), []);
    await capture('ajustes');
    // RF-38 e RF-50.
    await page.getByText(/^Os avisos são do app Android e não tocam nesta versão Web\./).waitFor();
    assert.equal(await page.getByRole('switch').count(), 0);
    assert.equal(await page.getByText('Quer receber lembretes?').count(), 0);
    const darkMode = () => page.evaluate(() => document.documentElement.classList.contains('dark'));
    await option(page, 'Escuro').click();
    await waitUntil('o tema escuro', darkMode);
    await capture('ajustes-escuro');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await capture('ajustes-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await option(page, 'Claro').click();
    await waitUntil('o tema claro', async () => !(await darkMode()));
    await act('Rever como funciona').click();
    await page.getByRole('heading', { name: 'Como funciona' }).waitFor();
    assert.deepEqual(await measureProblems(page), []);
    await back(page).click();
    await act('Política de privacidade').click();
    await page.getByRole('heading', { name: 'Política de privacidade' }).waitFor();
    await back(page).click();
    await act('Exportar o histórico').click();
    await dialog.waitFor();
    await option(page, 'Escolher os dias').click();
    await act('Exportar').click();
    await dialog.getByText('Escolha o primeiro dia.').waitFor();
    await capture('exportar');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page, '[role="dialog"]'), []);
    await capture('exportar-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByLabel('Primeiro dia').fill(days[41]);
    await page.getByLabel('Último dia').fill(days[40]);
    const chosen = await download(() => act('Exportar').click());
    assert.equal(chosen.name, `doses-${days[41]}_a_${days[40]}.csv`);
    const missing = (daysAgo, time) => `${inBrazil(days[daysAgo])};${time};'=1+1 ação;'1/2;Sem registro;;;`;
    assert.deepEqual(chosen.lines, [
      'sep=;', 'data;horario_previsto;remedio;quantidade;situacao;hora_registrada;observacao;enviada_em',
      missing(41, '00:05'), missing(41, '23:55'), missing(40, '00:05'), missing(40, '23:55'),
      `${inBrazil(days[40])};se necessário;Remédio C;1 comprimido;Tomada;${inBrazil(days[40])} 15:05;"dor; de ""cabeça""";${inBrazil(days[40])} 15:05`,
      '',
    ]);
    await page.getByText('Arquivo enviado para os downloads do navegador.').waitFor();
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(await measureProblems(page), []);

    await act('Exportar o histórico').click();
    const all = await download(() => act('Exportar').click());
    assert.equal(all.name, `doses-${days[0]}.csv`);
    // 75 dias inteiros, a primeira dose de hoje, a "se necessário", as duas linhas do alto e a última, vazia.
    assert.equal(all.lines.length, 75 * 2 + 1 + 1 + 3);
    assert.deepEqual([all.lines[2], all.lines.at(-2)], [missing(75, '00:05'), missing(0, '00:05')]);
    await dialog.waitFor({ state: 'hidden' });

    // Sem internet, pelo teclado: nada é baixado antes de a pessoa decidir.
    await context.setOffline(true);
    let downloads = 0;
    page.on('download', () => { downloads += 1; });
    const ask = async () => {
      await act('Exportar o histórico').focus();
      await page.keyboard.press('Enter');
      await act('Exportar').focus();
      await page.keyboard.press('Enter');
      await dialog.getByText('O servidor não respondeu. O arquivo terá só o que está neste aparelho e pode ficar incompleto.').waitFor({ timeout: 20_000 });
    };
    await ask();
    await capture('exportar-incompleto');
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page, '[role="dialog"]'), []);
    await page.setViewportSize({ width: 360, height: 740 });
    // O botão tocado saiu da tela: o teclado continua dentro do diálogo.
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.querySelector('[role="dialog"]').contains(document.activeElement)));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(downloads, 0);
    await ask();
    const partial = await download(async () => {
      await act('Exportar mesmo assim').focus();
      await page.keyboard.press('Enter');
    });
    assert.equal(partial.lines.length, all.lines.length);
    assert.match(partial.lines.at(-2), /;Sem registro neste aparelho;;;$/);
    assert.equal(partial.lines.filter((line) => line.includes(';Sem registro;')).length, 0);
    await context.setOffline(false);
  }, { timezoneId });
});

test('registrar: um toque perto do horário, pergunta longe dele, todos de uma vez, sem internet, e o registro de outro aparelho vale', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    const [today, nearNow] = await page.evaluate(() => [new Date().toLocaleDateString('sv'), new Date().toTimeString().slice(0, 5)]);
    const longName = 'Remédio de nome bem comprido 0,5 mg/mL';
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['06:00', nearNow, '23:50']);
    await seedMedication(uid, 'B', longName, '20 gotas em meio copo de água', ['06:00', nearNow]);
    await seedMedication(uid, 'C', 'Remédio C', '1 sachê', ['06:00']);
    await seedMedication(uid, 'D', 'Remédio D', '10 gotas', [], 'asNeeded');
    const act = (label) => page.getByRole('button', { name: label, exact: true });
    const slot = (time) => page.getByRole('heading', { name: time, exact: true }).locator('..');
    /** O que há no servidor: situação e hora, por dose. */
    const readDoses = async () =>
      Object.fromEntries(
        (await readCollection(`users/${uid}/doses`)).map(({ name, fields }) => [name.split('/').at(-1), [fields.status.stringValue, fields.takenAt.timestampValue ?? null]]),
      );
    const doseCount = async () => Object.keys(await readDoses()).length;
    const allSent = () => waitUntil('nada pendente', async () => (await page.getByText('Pendente de sincronização').count()) === 0, 60_000);
    const capture = async (name) => {
      if (process.env.E2E_CAPTURES) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${process.env.E2E_CAPTURES}/${name}.png` }));
    };

    /** Um toque a menos de 1 s de outro não registra nada (DEC-53). */
    const pause = () => page.waitForTimeout(1100);

    // META-2: um toque. O segundo, logo em seguida, não registra o remédio de baixo.
    await act(`Tomei, Remédio A, ${nearNow}`).waitFor();
    const { x, y, width, height } = await act(`Tomei, Remédio A, ${nearNow}`).boundingBox();
    await act(`Tomei, Remédio A, ${nearNow}`).scrollIntoViewIfNeeded();
    assert.ok(width >= 48 && height >= 48 && x >= 0 && y >= 0);
    await act(`Tomei, Remédio A, ${nearNow}`).dblclick();
    await slot(nearNow).getByText(/^Tomada às \d\d:\d\d$/).waitFor();
    await waitUntil('a dose no servidor', async () => (await doseCount()) === 1);
    assert.deepEqual(Object.keys(await readDoses()), [`A_${today}_${nearNow}`]);
    await capture('registrar');
    assert.deepEqual(await measureProblems(page), []);

    // Pular uma e "Tomei todos" nas outras duas, com uma pergunta só.
    await pause();
    await act('Pular, Remédio A, 06:00').click();
    await slot('06:00').getByText('Pulada', { exact: true }).waitFor();
    await pause();
    await act('Tomei todos, 06:00').click();
    const question = page.getByRole('dialog', { name: 'Quando você tomou?' });
    await question.getByText(`Remédio C, 1 sachê ${longName}, 20 gotas em meio copo de água`).waitFor();
    await capture('quando');
    await pause();
    await question.getByRole('button', { name: 'Outro horário' }).click();
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page, '[role="dialog"]'), []);
    await capture('quando-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await question.getByLabel('A que horas').fill('23:59');
    await question.getByRole('button', { name: 'Registrar' }).click();
    await question.getByText('Essa hora ainda não chegou.').waitFor();
    await question.getByLabel('A que horas').fill('06:40');
    await capture('quando-outro');
    await question.getByRole('button', { name: 'Registrar' }).click();
    await waitUntil('duas tomadas', async () => (await slot('06:00').getByText('Tomada às 06:40', { exact: true }).count()) === 2);
    assert.equal(await slot('06:00').getByText('40 min depois do horário').count(), 2);
    await waitUntil('quatro no servidor', async () => (await doseCount()) === 4);
    const sixFortyUtc = await page.evaluate((moment) => new Date(moment).toISOString(), `${today}T06:40:00`);
    const stored = await readDoses();
    assert.deepEqual(stored[`A_${today}_06:00`], ['skipped', null]);
    for (const id of ['B', 'C']) assert.equal(new Date(stored[`${id}_${today}_06:00`][1]).toISOString(), sixFortyUtc);

    // Antes do horário, confirma; Esc desiste.
    await pause();
    await act('Tomei, Remédio A, 23:50').click();
    const early = page.getByRole('dialog', { name: 'Registrar antes do horário?' });
    await early.getByText(/^Remédio A, 1 comprimido\s+O horário previsto é 23:50\./).waitFor();
    await page.keyboard.press('Escape');
    await early.waitFor({ state: 'detached' });
    assert.equal(await doseCount(), 4);
    await allSent();

    // Sem internet: vale na hora, sobrevive à página fechada e sobe uma vez. O "se necessário" pode ser desfeito.
    await waitUntil('o app guardado no navegador', async () => (await savedFiles(page)).includes('/'), 30_000);
    await context.setOffline(true);
    await pause();
    await act(`Tomei, ${longName}, ${nearNow}`).click();
    await slot(nearNow).getByText('Pendente de sincronização').waitFor();
    await pause();
    await act('Registrar, Remédio D').click();
    await page.getByText(/^Último registro.*: hoje às /).waitFor();
    await pause();
    await act('Desfazer, Remédio D').click();
    await waitUntil('desfeito', async () => (await page.getByText(/^Último registro/).count()) === 0);
    await pause();
    await act('Registrar, Remédio D').click();
    await page.getByText(/^Último registro.*: hoje às /).waitFor();
    await capture('se-necessario');
    await page.close();
    // Enquanto isso, outro aparelho registra a mesma dose.
    const text = (value) => ({ stringValue: value });
    const instant = { timestampValue: sixFortyUtc };
    await seed(uid, 'doses', `B_${today}_${nearNow}`, {
      medicationId: text('B'), medicationName: text(longName), doseLabel: text('20 gotas em meio copo de água'), day: text(today), slotTime: text(nearNow),
      scheduledFor: { timestampValue: (await readCollection(`users/${uid}/doses`)).find(({ name }) => name.endsWith(`A_${today}_${nearNow}`)).fields.scheduledFor.timestampValue },
      status: text('skipped'), takenAt: { nullValue: null }, timeZone: text(timezoneId), note: { nullValue: null }, createdAt: instant, updatedAt: instant,
    });
    const reopened = await context.newPage();
    await reopened.goto(origin);
    await reopened.getByText('Remédio D', { exact: true }).waitFor();
    await waitUntil('as duas pendentes ao reabrir', async () => (await reopened.getByText('Pendente de sincronização').count()) === 2);
    await context.setOffline(false);
    await waitUntil('nada pendente', async () => (await reopened.getByText('Pendente de sincronização').count()) === 0, 60_000);
    assert.equal((await readDoses())[`B_${today}_${nearNow}`][0], 'skipped', 'vale o que já estava no servidor');
    await reopened.getByRole('heading', { name: nearNow }).locator('..').getByText('Pulada', { exact: true }).waitFor();
    assert.equal(await doseCount(), 6, 'cada dose uma vez, e a desfeita não sobe');
  }, { timezoneId });
});

test('corrigir: desfazer, trocar a situação, a hora e a observação, e apagar, também sem internet', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    const today = await page.evaluate(() => new Date().toLocaleDateString('sv'));
    const longName = 'Remédio de nome bem comprido 0,5 mg/mL';
    await seedMedication(uid, 'A', longName, '20 gotas em meio copo de água', ['06:00']);
    const button = (name, on = page) => on.getByRole('button', { name, exact: true });
    const readDose = async () => {
      const found = await readCollection(`users/${uid}/doses`);
      assert.ok(found.length <= 1, 'no máximo um registro');
      return found[0]?.fields ?? null;
    };
    const shown = (text, on = page) => on.getByText(text, { exact: true }).waitFor();
    const capture = async (name) => {
      if (process.env.E2E_CAPTURES) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${process.env.E2E_CAPTURES}/${name}.png`, fullPage: true }));
    };
    /** Um toque a menos de 1 s de outro não registra nada (DEC-53). */
    const pause = () => page.waitForTimeout(1100);

    // Desfazer: volta a ficar sem registro, aqui e no servidor.
    await button(`Pular, ${longName}, 06:00`).click();
    await shown('Pulada');
    await waitUntil('a dose no servidor', async () => (await readDose()) !== null);
    await capture('desfazer');
    await pause();
    await button(`Desfazer, ${longName}, 06:00`).click();
    await shown('Sem registro');
    await waitUntil('desfeita no servidor', async () => (await readDose()) === null);

    // Pulada por engano: vira tomada, com hora e observação.
    await pause();
    await button(`Pular, ${longName}, 06:00`).click();
    await shown('Pulada');
    await waitUntil('de novo no servidor', async () => (await readDose()) !== null);
    const { createdAt } = await readDose();
    await pause();
    await button(`Corrigir, ${longName}, 06:00`).click();
    await page.getByRole('heading', { name: 'Corrigir registro' }).waitFor();
    await page.getByRole('radio', { name: 'Tomada' }).click();
    assert.equal(await page.getByLabel('Dia em que tomou').inputValue(), today);
    await button('Salvar').click();
    await shown('Informe a hora.');
    await page.getByLabel('Hora em que tomou').fill('23:59');
    await button('Salvar').click();
    await shown('Essa hora ainda não chegou.');
    assert.deepEqual(await measureProblems(page), []);
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page), []);
    await capture('corrigir-200');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByLabel('Hora em que tomou').fill('06:20');
    await page.getByLabel('Observação (opcional)').fill('depois do café');
    await capture('corrigir');
    await button('Salvar').click();
    await shown('Tomada às 06:20');
    await shown('Observação: depois do café');
    const sixTwenty = await page.evaluate((moment) => new Date(moment).toISOString(), `${today}T06:20:00`);
    await waitUntil('a correção no servidor', async () => (await readDose()).status.stringValue === 'taken');
    const corrected = await readDose();
    assert.equal(new Date(corrected.takenAt.timestampValue).toISOString(), sixTwenty);
    assert.equal(corrected.note.stringValue, 'depois do café');
    assert.deepEqual(corrected.createdAt, createdAt, 'a hora em que foi registrada não muda');
    assert.equal(await button(`Desfazer, ${longName}, 06:00`).count(), 0, 'corrigida, só se muda por "Corrigir"');
    await capture('corrigida');

    // Aberta pelo endereço, mostra o que está gravado, e Cancelar vai para Hoje.
    await waitUntil('o app guardado no navegador', async () => (await savedFiles(page)).includes('/'), 30_000);
    await page.goto(`${origin}/dose/${encodeURIComponent(`A_${today}_06:00`)}`);
    await page.getByLabel('Hora em que tomou').waitFor();
    assert.equal(await page.getByLabel('Hora em que tomou').inputValue(), '06:20');
    await button('Cancelar').click();
    await page.getByRole('heading', { name: 'Hoje', exact: true }).waitFor();

    // Sem internet: a correção vale na hora, sobrevive à página fechada e sobe depois.
    await context.setOffline(true);
    await button(`Corrigir, ${longName}, 06:00`).click();
    await page.getByRole('radio', { name: 'Pulada' }).click();
    await button('Salvar').click();
    await shown('Pulada');
    await shown('Pendente de sincronização');
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(origin);
    await shown('Pulada', reopened);
    await shown('Pendente de sincronização', reopened);
    assert.equal((await readDose()).status.stringValue, 'taken');
    await context.setOffline(false);
    await waitUntil('a correção subiu', async () => (await readDose()).status.stringValue === 'skipped', 60_000);
    assert.deepEqual((await readDose()).takenAt, { nullValue: null });

    // Apagar, sem internet, com a confirmação.
    await waitUntil('nada pendente', async () => (await reopened.getByText('Pendente de sincronização').count()) === 0, 60_000);
    await context.setOffline(true);
    await button(`Corrigir, ${longName}, 06:00`, reopened).click();
    await button('Apagar registro', reopened).click();
    const question = reopened.getByRole('dialog', { name: 'Apagar este registro?' });
    await question.getByText(/volta a ficar sem registro\.$/).waitFor();
    await question.getByRole('button', { name: 'Cancelar' }).click();
    await question.waitFor({ state: 'detached' });
    await button('Apagar registro', reopened).click();
    await question.getByRole('button', { name: 'Apagar registro' }).click();
    await button(`Tomei, ${longName}, 06:00`, reopened).waitFor();
    assert.notEqual(await readDose(), null);
    await context.setOffline(false);
    await waitUntil('apagada no servidor', async () => (await readDose()) === null, 60_000);
  }, { timezoneId });
});

test('apagar um remédio: sem internet não apaga nada, interrompido continua ao abrir, e a mudança atrasada é recusada', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['08:00', '20:00']);
    await seedMedication(uid, 'B', 'Remédio B', '5 ml', ['07:00']);
    await seedDoses(uid, 'A', 501);
    await seedDoses(uid, 'B', 1);
    /** Doses, agendas e situação de um remédio no servidor. */
    const onServer = async (id) => {
      const ofMedication = async (name) =>
        (await readCollection(`users/${uid}/${name}`)).filter(({ fields }) => fields.medicationId.stringValue === id).length > 0;
      const medication = (await readCollection(`users/${uid}/medications`)).find(({ name }) => name.endsWith(`/${id}`));
      return [await ofMedication('doses'), await ofMedication('schedules'), medication?.fields.status.stringValue ?? null].join();
    };
    const changing = (target, name) => target.getByRole('button', { name: `Mudar, ${name}` });
    const eraseOne = page.getByRole('button', { name: 'Apagar remédio' });
    const dialog = page.getByRole('dialog', { name: 'Apagar Remédio A?' });
    const confirm = dialog.getByRole('button', { name: 'Apagar para sempre' });

    // Outro aparelho, com uma mudança no A que ainda não chegou ao servidor.
    const otherDevice = await browser.newContext({ locale: 'pt-BR' });
    const other = await otherDevice.newPage();
    await other.goto(origin);
    await signIn(other).click();
    await start(other).click();
    await medications(other).click();
    await changing(other, 'Remédio A').click();
    await otherDevice.setOffline(true);
    await other.getByLabel('Nome do remédio').fill('Remédio A atrasado');
    await saveForm(other).click();
    await card(other, 'Remédio A atrasado').getByText('Pendente de sincronização').waitFor();

    await medications(page).click();
    await changing(page, 'Remédio A').click();
    await eraseOne.click();
    await dialog.getByText(/^O remédio, os horários e 501 registros de dose serão apagados\. Não dá para desfazer\./).waitFor();
    await page.setViewportSize({ width: 180, height: 370 });
    assert.deepEqual(await measureProblems(page, '[role="dialog"]'), []);
    await page.setViewportSize({ width: 360, height: 740 });
    if (process.env.E2E_CAPTURES) await page.waitForTimeout(500).then(() => page.screenshot({ path: `${process.env.E2E_CAPTURES}/apagar.png` }));
    // A alternativa leva à confirmação de encerrar, e desistir dela não muda nada.
    await dialog.getByRole('button', { name: 'Encerrar uso' }).click();
    await page.getByRole('dialog', { name: 'Encerrar o uso de Remédio A?' }).getByRole('button', { name: 'Cancelar' }).click();

    await context.setOffline(true);
    await eraseOne.click();
    await dialog.getByText(/^O remédio, os horários e todo o histórico de doses dele serão apagados\./).waitFor();
    await confirm.click();
    await page.getByRole('alert').getByText('Para apagar o remédio, é preciso estar conectado à internet. Nada foi apagado.').waitFor();
    if (process.env.E2E_CAPTURES) await page.screenshot({ path: `${process.env.E2E_CAPTURES}/apagar-offline.png` });
    await context.setOffline(false);
    assert.equal(await onServer('A'), 'true,true,active');

    // A conexão cai depois das doses.
    await context.route(/documents.*:runQuery/, (route) =>
      route.request().postData().includes('schedules') ? route.abort('internetdisconnected') : route.continue(),
    );
    await eraseOne.click();
    await confirm.click();
    await page.getByText(/^Apagando um remédio e o histórico dele\./).waitFor();
    assert.equal(await card(page, 'Remédio A').count(), 0);
    if (process.env.E2E_CAPTURES) await page.screenshot({ path: `${process.env.E2E_CAPTURES}/apagando.png` });
    await waitUntil('só as doses apagadas', async () => (await onServer('A')) === 'false,true,deleting');

    // Ao abrir de novo, continua sozinho, e o remédio não volta a aparecer.
    await page.reload();
    await card(page, 'Remédio B').waitFor();
    assert.equal(await card(page, 'Remédio A').count(), 0);
    await context.unrouteAll();
    await page.reload();
    await waitUntil('tudo apagado', async () => (await onServer('A')) === 'false,false,');
    await page.getByText(/^Apagando um remédio/).waitFor({ state: 'detached' });
    await card(page, 'Remédio B').waitFor();
    assert.equal(await card(page, 'Remédio A').count(), 0);

    // O outro aparelho volta: a mudança é recusada, e ele explica.
    await otherDevice.setOffline(false);
    await other.getByText('Uma mudança não foi salva, porque o remédio foi apagado em outro aparelho.').filter({ visible: true }).waitFor({ timeout: 60_000 });
    await waitUntil('some do outro aparelho', async () => (await other.getByText(/Remédio A/).count()) === 0);
    await otherDevice.close();
    assert.deepEqual([await onServer('A'), await onServer('B')], ['false,false,', 'true,true,active']);
  }));

test('com zoom de 200% numa tela de 360 px, o cadastro inteiro cabe e se toca', () =>
  withPage(async ({ page }) => {
    await enter(page);
    // O zoom de 200% deixa a página com metade da largura e da altura.
    await page.setViewportSize({ width: 180, height: 370 });
    await medications(page).click();
    await addNew(page).click();
    await fillBasics(page, 'Remédio com um nome comprido de verdade e sem abreviação', 'Metade de um comprimido');
    await option(page, 'A cada tantas horas').click();
    await option(page, '12 horas').click();
    await page.getByLabel('Primeiro horário').fill('07:30');
    await option(page, 'Em horários fixos').click();
    await page.getByRole('button', { name: 'Adicionar horário' }).click();
    await page.getByLabel('Horário 1', { exact: true }).fill('07:30');
    await option(page, 'Só em alguns dias').click();
    await option(page, 'Em outro dia').click();
    await option(page, 'Tem um último dia').click();
    await saveForm(page).click();
    await page.getByText('Preencha ou remova o horário vazio.').waitFor();
    assert.deepEqual(await measureProblems(page), []);

    await page.getByRole('button', { name: 'Remover horário 2' }).click();
    await option(page, 'domingo', 'checkbox').click();
    await option(page, 'Hoje').click();
    await option(page, 'Sem data para terminar').click();
    await saveForm(page).click();
    await card(page, 'Remédio com um nome comprido de verdade e sem abreviação').getByText('Domingo: 07:30').waitFor();
    assert.deepEqual(await measureProblems(page), []);
  }));

/** O que passa da largura da tela, tem texto cortado ou não oferece 48 × 48 livres ao toque. */
const measureProblems = (page, area = '[role="main"]') =>
  page.evaluate(async (selector) => {
    const problems = [];
    const width = document.documentElement.clientWidth;
    // A tela anterior continua na página, escondida.
    const visible = (wanted) => [...document.querySelectorAll(wanted)].filter((element) => element.checkVisibility({ visibilityProperty: true }));
    const [main, ...others] = visible(selector);
    if (!main || others.length > 0) return [`${others.length + (main ? 1 : 0)} telas à vista`];
    const bar = selector.includes('main') ? visible('[role="tablist"]') : [];
    const nameOf = (element) => (element.getAttribute('aria-label') ?? element.textContent).slice(0, 40);
    const touchable = [];
    for (const element of [main, ...bar].flatMap((part) => [...part.querySelectorAll('*')])) {
      const { left, right, width: own, height } = element.getBoundingClientRect();
      if (element.tagName === 'svg' && Math.round(own) !== Number(element.getAttribute('width'))) problems.push(`ícone com ${own} de largura`);
      if (own === 0 || element.closest('svg')) continue;
      const name = nameOf(element);
      if (left < -0.5 || right > width + 0.5) problems.push(`${name} sai da tela: ${left} a ${right}`);
      if (element.scrollWidth > element.clientWidth + 1 && element.tagName !== 'INPUT' && element.tagName !== 'TEXTAREA' && element.clientWidth > 0) {
        problems.push(`${name} não cabe: ${element.scrollWidth} em ${element.clientWidth}`);
      }
      const isTouchable =
        ['button', 'link', 'radio', 'checkbox', 'switch', 'tab'].includes(element.getAttribute('role')) || ['A', 'BUTTON', 'INPUT', 'TEXTAREA'].includes(element.tagName);
      if (!isTouchable) continue;
      if (own < 47.5 || height < 47.5) problems.push(`${name} tem ${own} × ${height}`);
      // Desligado, não recebe o toque: dele só interessa o tamanho.
      else if (!element.matches(':disabled, [aria-disabled="true"]')) touchable.push(element);
    }
    /** Quanto do controle responde ao toque, a partir do meio, até 24 px para cada lado. */
    const freeArea = (element) => {
      const { left, top, width: own, height } = element.getBoundingClientRect();
      const [x, y] = [left + own / 2, top + height / 2];
      const reach = (dx, dy) => {
        let distance = 0;
        while (distance < 24 && element.contains(document.elementFromPoint(x + dx * distance, y + dy * distance))) distance += 1;
        return distance;
      };
      return [reach(-1, 0) + reach(1, 0), reach(0, -1) + reach(0, 1)];
    };
    // Cada um é trazido à vista, como quem rola a tela, e o que está por cima dele ou o corta é descontado.
    for (const element of touchable) {
      let free = [0, 0];
      // As doses que chegam e as linhas que o Histórico troca empurram o controle: aí ele é trazido de novo.
      for (let attempt = 0; attempt < 20 && element.isConnected && Math.min(...free) < 47; attempt += 1) {
        element.scrollIntoView({ block: 'center', behavior: 'instant' });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        free = freeArea(element);
      }
      if (element.isConnected && Math.min(...free) < 47) problems.push(`${nameOf(element)} só tem ${free.join(' × ')} livres ao toque`);
    }
    return [...new Set(problems)];
  }, area);

/** RNF-02. O zoom de 200% deixa a página com metade da largura e da altura. */
const SHAPES = { 'em pé': [360, 740], 'em pé, 200%': [180, 370], deitado: [740, 360], 'deitado, 200%': [370, 180], computador: [1280, 800] };

test('todas as telas e perguntas cabem e se tocam: em pé, deitado, no computador e com zoom de 200%', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    const found = [];
    const measured = new Set();
    /** `name` é o arquivo da tela em `app/`, ou o título da pergunta. */
    async function measure(name, area) {
      for (const [shape, [width, height]] of Object.entries(SHAPES)) {
        await page.setViewportSize({ width, height });
        for (const problem of await measureProblems(page, area)) found.push(`${name}, ${shape}: ${problem}`);
        if (process.env.E2E_CAPTURES) await page.screenshot({ path: `${process.env.E2E_CAPTURES}/${name.replace(/[^\p{L}\d]+/gu, '-')}-${width}.png` });
      }
      await page.setViewportSize({ width: 360, height: 740 });
      measured.add(name);
    }
    const act = (name) => page.getByRole('button', { name, exact: true });
    const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor();
    /** Um toque a menos de 1 s de outro não registra nada (DEC-53). */
    const pause = () => page.waitForTimeout(1100);
    /** Abre a pergunta, mede e desiste dela. */
    async function measureQuestion(title, opener, prepare = () => undefined) {
      await opener.click();
      const question = page.getByRole('dialog', { name: title, exact: true });
      await question.waitFor();
      await prepare(question);
      await measure(title, '[role="dialog"]');
      await page.keyboard.press('Escape');
      await question.waitFor({ state: 'detached' });
    }

    await signIn(page).waitFor();
    await measure('(auth)/sign-in');
    await page.goto(`${origin}/privacy`);
    await heading('Política de privacidade');
    await measure('privacy');
    await page.goto(`${origin}/nao-existe`);
    await heading('Página não encontrada');
    await measure('+not-found');
    await act('Ir para o início').click();
    await signIn(page).click();
    await consent(page).waitFor();
    await measure('consent');
    await measureQuestion('Sair sem autorizar?', act('Não autorizo'));
    await consent(page).click();
    await next(page).click();
    await start(page).waitFor();
    await measure('onboarding');
    await start(page).click();
    await home(page).waitFor();
    await measure('(app)/(tabs)/index');

    const [uid] = await readUserIds();
    const today = await page.evaluate(() => new Date().toLocaleDateString('sv'));
    const longName = 'Remédio de nome bem comprido 0,5 mg/mL';
    await seedMedication(uid, 'A', longName, '20 gotas em meio copo de água', ['06:00', '23:50']);
    await seedMedication(uid, 'C', 'Remédio C', '1 sachê', [], 'asNeeded');
    await heading('Se necessário');
    await measure('(app)/(tabs)/index');
    await measureQuestion('Registrar antes do horário?', act(`Tomei, ${longName}, 23:50`));
    await pause();
    await measureQuestion('Quando você tomou?', act(`Tomei, ${longName}, 06:00`), (question) => question.getByRole('button', { name: 'Outro horário' }).click());
    await pause();
    await act(`Pular, ${longName}, 06:00`).click();
    await pause();
    await act(`Corrigir, ${longName}, 06:00`).click();
    await heading('Corrigir registro');
    await page.getByRole('radio', { name: 'Tomada' }).click();
    await measure('(app)/dose/[id]');
    await measureQuestion('Apagar este registro?', act('Apagar registro'));

    await page.goto(`${origin}/slot/${today}/2350`);
    await heading('Doses do horário');
    await act(`Tomei, ${longName}, 23:50`).waitFor();
    await measure('(app)/slot/[day]/[time]');
    await page.goto(`${origin}/history/${today}`);
    await heading('Doses do dia');
    await act(`Tomei, ${longName}, 23:50`).waitFor();
    await measure('(app)/history/[day]');

    await page.goto(`${origin}/history`);
    await page.getByRole('button', { name: /^Abrir / }).first().waitFor();
    await measure('(app)/(tabs)/history');
    await measureQuestion('Filtrar por remédio', page.getByRole('button', { name: /^Filtrar por remédio\. / }));

    await medications(page).click();
    await addNew(page).waitFor();
    await measure('(app)/(tabs)/medications');
    await addNew(page).click();
    await option(page, 'Em horários fixos').click();
    await option(page, 'Só em alguns dias').click();
    await measure('(app)/medications/new');
    await page.goBack();
    await page.getByRole('button', { name: `Mudar, ${longName}` }).click();
    await act('Encerrar uso').waitFor();
    await measure('(app)/medications/[id]');
    await measureQuestion(`Encerrar o uso de ${longName}?`, act('Encerrar uso'));
    await measureQuestion(`Apagar ${longName}?`, act('Apagar remédio'));
    await page.goBack();

    await settings(page).click();
    await leave(page).waitFor();
    await measure('(app)/(tabs)/settings');
    await measureQuestion('Exportar o histórico', act('Exportar o histórico'), () => option(page, 'Escolher os dias').click());
    await act('Rever como funciona').click();
    await heading('Como funciona');
    await measure('(app)/how-it-works');
    await back(page).click();

    // Com algo por enviar, sair pergunta.
    await context.setOffline(true);
    await register(page, 'Remédio perdido');
    await settings(page).click();
    await measureQuestion('Há registros não enviados', leave(page));
    await context.setOffline(false);

    // A exclusão que para no meio tem a própria tela.
    await context.route(/documents.*:runQuery/, (route) => route.abort('internetdisconnected'));
    await measureQuestion('Excluir a conta para sempre?', erase(page));
    await erase(page).click();
    await eraseForever(page).click();
    await keepErasing(page).waitFor({ timeout: 60_000 });
    await measure('delete-account');

    assert.deepEqual(found, []);
    // Tela nova sem medida reprova aqui.
    const routes = (await readdir('app', { recursive: true })).filter((file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx')).map((file) => file.slice(0, -'.tsx'.length));
    assert.ok(routes.length > 10);
    assert.deepEqual(routes.filter((route) => !measured.has(route)), [], 'toda tela é medida');
  }, { timezoneId });
});

test('excluir a conta: sem internet não apaga nada, interrompida continua, e no fim não sobra nada', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    await register(page, 'Remédio enviado');
    await seedDose(uid);
    const everything = ['doses', 'schedules', 'medications', 'users'];
    await waitUntil('a conta com dados', async () => (await readAccount(uid)).join() === everything.join());

    // Outro aparelho, com um registro que ainda não chegou ao servidor.
    const otherDevice = await browser.newContext({ locale: 'pt-BR' });
    const other = await otherDevice.newPage();
    await other.goto(origin);
    await signIn(other).click();
    await start(other).click();
    await home(other).waitFor();
    await otherDevice.setOffline(true);
    await register(other, 'Remédio atrasado');

    const tab = await context.newPage();
    await tab.goto(origin);
    await home(tab).waitFor();

    await settings(page).click();
    await context.setOffline(true);
    await erase(page).click();
    await eraseForever(page).click();
    await page.getByRole('alert').getByText('Para excluir a conta, é preciso estar conectado à internet. Nada foi apagado.').waitFor();
    await context.setOffline(false);
    assert.deepEqual([await readAccount(uid), await readMarkedIds()], [everything, []]);

    // A conexão cai depois das doses.
    await context.route(/documents.*:runQuery/, (route) =>
      route.request().postData().includes('schedules') ? route.abort('internetdisconnected') : route.continue(),
    );
    await erase(page).click();
    await eraseForever(page).click();
    await keepErasing(page).waitFor();
    await keepErasing(tab).waitFor();
    await page.getByText('Já apagado do servidor: doses.').waitFor();
    assert.deepEqual([await readAccount(uid), await readMarkedIds()], [everything.slice(1), [uid]]);
    assert.deepEqual(await readSignInIds(), [uid]);
    await context.unrouteAll();

    await page.reload();
    await page.getByText('Já apagado do servidor: doses.').waitFor();
    await keepErasing(page).click();
    await erasedNotice(page).waitFor();
    await signIn(tab).waitFor();
    assert.deepEqual([await readAccount(uid), await readMarkedIds(), await readSignInIds()], [[], [uid], []]);
    const traces = async (target) => {
      const data = await savedData(target);
      return ['Remédio', uid, 'pessoa@example.com', 'accepted-consent', 'account-deletion'].filter((text) => data.includes(text));
    };
    await waitUntil('nada da conta no navegador', async () => (await traces(page)).length === 0);

    // O outro aparelho volta: o registro dele é recusado, e a cópia que guardava é apagada.
    await otherDevice.setOffline(false);
    await keepErasing(other).waitFor({ timeout: 60_000 });
    await keepErasing(other).click();
    await signIn(other).waitFor();
    await waitUntil('nada da conta no outro aparelho', async () => (await traces(other)).length === 0);
    assert.deepEqual([await readAccount(uid), await readSignInIds()], [[], []]);
    await otherDevice.close();

    // Quem volta começa do zero, com outra conta de acesso.
    await signIn(page).click();
    await consent(page).waitFor();
    assert.equal(await readProfile(), null);
    assert.notDeepEqual(await readSignInIds(), [uid]);
  }));

test('quem entrou há mais tempo confirma com o Google antes, e quem não autoriza também pode excluir', () =>
  withPage(async ({ context, page }) => {
    await signIn(page).click();
    await consent(page).waitFor();
    // O emulador não deixa entrar no passado: a resposta dele chega com a entrada de 10 minutos atrás.
    await context.route(/securetoken.*\/token/, async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const [header, payload, signature] = body.id_token.split('.');
      const claims = JSON.parse(Buffer.from(payload, 'base64url'));
      const old = Buffer.from(JSON.stringify({ ...claims, auth_time: claims.iat - 600 })).toString('base64url');
      const token = [header, old, signature].join('.');
      await route.fulfill({ response, json: { ...body, id_token: token, access_token: token } });
    });
    await erase(page).click();
    await eraseForever(page).click();
    await page.getByText(/^Por segurança, o Google precisa confirmar que é você .* Nada foi apagado ainda\.$/).waitFor();
    assert.deepEqual(await readMarkedIds(), []);
    assert.equal((await readSignInIds()).length, 1);

    await context.unrouteAll();
    await page.getByRole('button', { name: 'Confirmar com o Google' }).click();
    await erasedNotice(page).waitFor();
    assert.deepEqual(await readSignInIds(), []);
  }));

test('com os servidores fora do ar ou mudos, o app abre em até 10 s na mesma conta', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    const [uid] = await readUserIds();
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['00:00', '23:59']);
    await page.getByText('Sem registro', { exact: true }).waitFor();

    const servers = {
      'fora do ar': (route) => route.abort('internetdisconnected'),
      // Aceita o pedido e nunca responde, como com sinal fraco.
      mudo: () => undefined,
    };
    for (const [state, answer] of Object.entries(servers)) {
      let requests = 0;
      await context.route(`${DATABASE}/**`, answer);
      await context.route(AUTH_EMULATOR, (route) => {
        requests += 1;
        return answer(route);
      });
      const start = Date.now();
      await page.reload();
      await home(page).waitFor({ timeout: 10_000 });
      process.stdout.write(`# servidor ${state}: abriu em ${((Date.now() - start) / 1000).toFixed(1)} s\n`);
      assert.ok(requests > 0, 'o app deve ter tentado conferir a conta');
      // SEG-08: sem a resposta do servidor, a falta de um registro não é afirmada.
      await page.getByText('Sem registro neste aparelho', { exact: true }).waitFor({ timeout: 20_000 });
      assert.equal(await page.getByText('Sem registro', { exact: true }).count(), 0);
      await context.unrouteAll();
    }
  }));

test('com o banco e o login mudos, nada fica preso: autorizar, registrar, exportar, apagar, excluir e sair respondem', () => {
  const timezoneId = middayZone();
  return withPage(async ({ context, page }) => {
    // Aceitam o pedido e nunca respondem, como com sinal fraco.
    const silence = async () => {
      await context.route(`${DATABASE}/**`, () => undefined);
      await context.route(AUTH_EMULATOR, () => undefined);
    };
    const act = (name) => page.getByRole('button', { name, exact: true });
    const alert = (text) => page.getByRole('alert').getByText(text);
    /** Faz e espera a resposta na tela, no prazo do plano: 10 s, com folga para a máquina. */
    async function answers(description, run, answer, limit = 12_000) {
      const startedAt = Date.now();
      await run();
      await answer.waitFor({ timeout: limit });
      process.stdout.write(`# servidor mudo, ${description}: ${((Date.now() - startedAt) / 1000).toFixed(1)} s\n`);
    }

    await signIn(page).click();
    await consent(page).click();
    await silence();
    await answers('autorizar', () => next(page).click(), alert('O servidor não respondeu. Verifique a conexão e tente de novo.'));
    await context.unrouteAll();
    assert.equal(await readProfile(), null, 'o aceite sem resposta não fica na fila');
    await next(page).click();
    await start(page).click();
    await home(page).waitFor();

    const [uid] = await readUserIds();
    await seedMedication(uid, 'A', 'Remédio A', '1 comprimido', ['06:00']);
    await seedMedication(uid, 'B', 'Remédio B', '5 ml', ['07:00']);
    const everything = await readAccount(uid);
    await act('Pular, Remédio B, 07:00').waitFor();
    await silence();
    await answers('abrir', () => page.reload(), act('Pular, Remédio A, 06:00'));
    await answers('registrar', () => act('Pular, Remédio A, 06:00').click(), page.getByText('Pendente de sincronização'), 2_000);
    await answers('Histórico', () => tab(page, 'Histórico').click(), page.getByText('O servidor ainda não respondeu. Esta lista pode estar incompleta.'));
    await page.getByText(/^06:00: Remédio A/).filter({ visible: true }).first().waitFor();
    await answers('Remédios', () => medications(page).click(), card(page, 'Remédio A'), 2_000);

    await page.getByRole('button', { name: 'Mudar, Remédio A' }).click();
    const erasing = page.getByRole('dialog', { name: 'Apagar Remédio A?' });
    await act('Apagar remédio').click();
    await answers('apagar um remédio', () => erasing.getByRole('button', { name: 'Apagar para sempre' }).click(), alert('Para apagar o remédio, é preciso estar conectado à internet. Nada foi apagado.'), 22_000);
    await page.goBack();

    await settings(page).click();
    await act('Exportar o histórico').click();
    await answers('exportar', () => act('Exportar').click(), page.getByRole('dialog').getByText(/^O servidor não respondeu\. O arquivo terá só o que está neste aparelho/));
    await page.keyboard.press('Escape');
    await erase(page).click();
    await answers('excluir a conta', () => eraseForever(page).click(), alert('Para excluir a conta, é preciso estar conectado à internet. Nada foi apagado.'), 22_000);
    await answers('sair', () => leave(page).click(), page.getByText(/^Ainda não chegaram ao servidor: /), 5_000);
    await act('Continuar no app').click();
    assert.deepEqual([await readAccount(uid), await readMarkedIds()], [everything, []]);

    // Quando ele volta a responder, a dose sobe, uma vez, e nada do que foi recusado acontece depois.
    await context.unrouteAll();
    await page.reload();
    await waitUntil('a dose no servidor', async () => (await readCollection(`users/${uid}/doses`)).length === 1, 60_000);
    await tab(page, 'Hoje').click();
    await page.getByText('Pendente de sincronização').waitFor({ state: 'detached', timeout: 60_000 });
    assert.equal(await readMedications(uid), 'Remédio A,Remédio B');
    assert.deepEqual([await readMarkedIds(), (await readSignInIds()).length], [[], 1]);
  }, { timezoneId });
});

test('fechada e reaberta sem internet, a página abre na mesma conta', () =>
  withPage(async ({ context, page }) => {
    await enter(page);
    // A cópia começa 10 s depois da primeira abertura.
    await waitUntil('o app guardado no navegador', async () => (await savedFiles(page)).includes('/'), 30_000);
    const files = await savedFiles(page);
    assert.ok(files.length > 1);
    assert.deepEqual(files.filter((file) => file !== '/' && !file.startsWith('/_expo/static/')), [], 'só arquivos do app');

    await page.close();
    await context.setOffline(true);
    const reopened = await context.newPage();
    await reopened.goto(`${origin}/sign-in`);
    await home(reopened).waitFor({ timeout: 10_000 });
  }));

test('o app guardado no navegador não prende ninguém numa versão antiga ou quebrada', async () => {
  const worker = readFileSync('public/app-sw.js');
  const site = { version: 1, isDown: false, isIncomplete: false, scriptDelay: 0, isMute: false };
  const script = (version) => `/_expo/static/js/v${version}.js`;
  const fakeSite = createServer(async (request, response) => {
    const { version, isDown, isIncomplete, scriptDelay, isMute } = site;
    if (isMute) return;
    const send = (status, type, body) => response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(body);
    if (isDown) send(500, 'text/html', 'erro');
    else if (request.url === '/app-sw.js') send(200, 'text/javascript', worker);
    else if (request.url === '/politica.html') send(200, 'text/html', 'política');
    else if (!request.url.startsWith('/_expo/')) send(200, 'text/html', `<p id="v"></p><script src="${script(version)}"></script>`);
    // Só a versão publicada está no servidor.
    else if (request.url !== script(version) || isIncomplete) send(404, 'text/plain', '');
    else {
      await new Promise((resolve) => setTimeout(resolve, scriptDelay));
      const code = `document.getElementById('v').textContent = 'v${version}'; navigator.serviceWorker.register('/app-sw.js');`;
      send(200, 'text/javascript', code);
    }
  });
  await new Promise((resolve) => fakeSite.listen(0, '127.0.0.1', resolve));
  const context = await browser.newContext();
  try {
    const address = `http://127.0.0.1:${fakeSite.address().port}`;
    const page = await context.newPage();
    const open = async (pathname = '/historico') => {
      await page.goto(address + pathname);
      return (await page.textContent('body')).trim();
    };
    const keeps = (...versions) => {
      const expected = ['/', ...versions.map(script)].join();
      return waitUntil(`arquivos guardados: ${expected}`, async () => (await savedFiles(page)).join() === expected);
    };

    assert.equal(await open(), 'v1');
    await keeps(1);

    site.version = 2;
    assert.equal(await open(), 'v2', 'a versão nova vale já na primeira abertura');
    await keeps(1, 2);

    site.isDown = true;
    assert.equal(await open(), 'v2', 'servidor com erro: abre a guardada');
    site.isDown = false;

    // A página nova chega ao servidor antes do arquivo dela.
    Object.assign(site, { version: 3, isIncomplete: true });
    assert.equal(await open(), 'v2', 'publicação pela metade: abre a última completa');
    await context.setOffline(true);
    assert.equal(await open(), 'v2', 'e também sem rede');
    await context.setOffline(false);
    site.isIncomplete = false;
    assert.equal(await open(), 'v3');
    await keeps(2, 3);

    // Sinal fraco: a versão nova demora mais que a espera e termina de chegar com a antiga na tela.
    Object.assign(site, { version: 4, scriptDelay: 4000 });
    assert.equal(await open(), 'v3', 'enquanto a nova não chega, vale a guardada');
    await keeps(3, 4);
    site.scriptDelay = 0;
    assert.equal(await open(), 'v4');

    assert.equal(await open('/politica.html'), 'política', 'arquivo do site não vira tela do app');

    const cdp = await context.newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: address, quotaSize: 1 });
    site.version = 5;
    assert.equal(await open(), 'v5', 'navegador sem espaço: a versão nova abre pela rede');

    site.isMute = true;
    const start = Date.now();
    assert.equal(await open(), 'v4', 'servidor mudo: abre a guardada');
    assert.ok(Date.now() - start < 8000, 'em poucos segundos');
  } finally {
    await context.close();
    fakeSite.closeAllConnections();
    fakeSite.close();
  }
});
