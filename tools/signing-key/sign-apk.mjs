// Troca a assinatura de um APK pela da chave de produção e mostra o SHA-1 dela.
// Uso: APK_KEY_BASE64=… APK_KEY_PASSWORD=… node tools/signing-key/sign-apk.mjs <entrada.apk> <saida.apk>
// Só usa o que vem no Node e no Android SDK: nenhum pacote do npm roda perto da chave.
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [input, output] = process.argv.slice(2);
const password = process.env.APK_KEY_PASSWORD.trim();
const tools = path.join(process.env.ANDROID_HOME, 'build-tools');
const latest = readdirSync(tools).sort(new Intl.Collator('en', { numeric: true }).compare).at(-1);
const apksigner = (...args) =>
  spawnSync(path.join(tools, latest, 'apksigner'), args, { encoding: 'utf8', env: { ...process.env, APK_KEY_PASSWORD: password } });

function fail(reason, { stderr }) {
  process.stdout.write(`::error::${reason}\n${stderr}\n`);
  process.exit(1);
}

const folder = mkdtempSync(path.join(tmpdir(), 'chave-'));
const key = path.join(folder, 'chave.p12');
let signed;
try {
  writeFileSync(key, Buffer.from(process.env.APK_KEY_BASE64, 'base64'), { mode: 0o600 });
  signed = apksigner('sign', '--ks', key, '--ks-type', 'PKCS12', '--ks-pass', 'env:APK_KEY_PASSWORD', '--out', output, input);
} finally {
  rmSync(folder, { recursive: true });
}
if (signed.status !== 0) fail('A chave não abriu: APK_KEY_BASE64 ou APK_KEY_PASSWORD está errado ou incompleto', signed);

const verified = apksigner('verify', '--print-certs', output);
const digests = [...verified.stdout.matchAll(/certificate SHA-1 digest: ([0-9a-f]{40})/g)].map(([, digest]) => digest);
if (verified.status !== 0 || new Set(digests).size !== 1) fail('O APK não ficou com uma assinatura só', verified);
process.stdout.write(`${digests[0].toUpperCase().match(/../g).join(':')}\n`);
