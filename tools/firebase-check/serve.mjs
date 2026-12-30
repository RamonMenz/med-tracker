// Abre neste computador a página que confere o projeto Firebase de teste (T-704). Uso: ver README.md.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const PORT = 8097;
const REQUIRED = {
  apiKey: 'EXPO_PUBLIC_FIREBASE_API_KEY',
  authDomain: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  projectId: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  appId: 'EXPO_PUBLIC_FIREBASE_APP_ID',
};

/** Dentro de `firebase emulators:exec`, a página fala só com os emuladores. */
function readConfig() {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return { isEmulated: true, options: { apiKey: 'fixture-api-key', projectId: 'demo-med-tracker' } };
  }
  const missing = Object.values(REQUIRED).filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    process.stderr.write(`Faltam no .env.local: ${missing.join(', ')}. O .env.example diz onde achar cada valor.\n`);
    process.exit(1);
  }
  return { isEmulated: false, options: Object.fromEntries(Object.entries(REQUIRED).map(([key, name]) => [key, process.env[name].trim()])) };
}

const config = JSON.stringify(readConfig());
const here = (name) => new URL(name, import.meta.url);
const sdk = (name) => new URL(`../../node_modules/firebase/${name}`, import.meta.url);

/** Só estes endereços existem. */
const FILES = {
  '/': ['text/html; charset=utf-8', () => readFile(here('index.html'))],
  '/check.js': ['text/javascript', () => readFile(here('check.js'))],
  '/config.json': ['application/json', () => config],
  ...Object.fromEntries(
    ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map((name) => [
      `/${name}`,
      // Os arquivos prontos do pacote buscam uns aos outros no site do Google. Aqui, saem todos do node_modules.
      ['text/javascript', async () => (await readFile(sdk(name), 'utf8')).replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\//g, './')],
    ]),
  ),
};

createServer(async (request, response) => {
  const [type, read] = FILES[request.url] ?? [];
  if (!read) return response.writeHead(404).end();
  try {
    const content = await read();
    return response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(content);
  } catch {
    return response.writeHead(500).end('Rode `npm ci` antes.');
  }
}).listen(PORT, '127.0.0.1', () => process.stdout.write(`Abra http://localhost:${PORT} no Chrome. Para encerrar, Ctrl+C.\n`));
