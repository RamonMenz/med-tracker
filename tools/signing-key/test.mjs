// Cria uma chave descartável e assina com ela um APK vazio, como no release. Uso: node --test tools/signing-key/test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import forge from 'node-forge';

import { createKey, openKey } from './key.js';

const SCRIPT = fileURLToPath(new URL('./sign-apk.mjs', import.meta.url));
const sdk = process.env.ANDROID_HOME;
// No CI o SDK sempre existe: lá, a falta dele é uma falha.
const skip = !sdk && !process.env.CI && 'precisa do Android SDK';
const folder = mkdtempSync(path.join(tmpdir(), 'assinatura-'));
const latest = (name) => path.join(sdk, name, readdirSync(path.join(sdk, name)).sort(new Intl.Collator('en', { numeric: true }).compare).at(-1));
const sign = (base64, password) =>
  spawnSync(process.execPath, [SCRIPT, path.join(folder, 'vazio.apk'), path.join(folder, 'assinado.apk')], {
    encoding: 'utf8',
    env: { ...process.env, APK_KEY_BASE64: base64, APK_KEY_PASSWORD: password },
  });

let key;
before(async () => {
  key = await createKey(forge);
});
after(() => rmSync(folder, { recursive: true }));

test('a chave só abre com a senha dela, e cada uma é diferente', async () => {
  const sha1 = openKey(forge, key.base64, key.password);
  assert.match(sha1, /^([0-9A-F]{2}:){19}[0-9A-F]{2}$/);
  assert.match(key.password, /^[A-Za-z2-9]{32}$/);
  assert.throws(() => openKey(forge, key.base64, `${key.password}x`));
  const other = await createKey(forge);
  assert.notEqual(other.password, key.password);
  assert.notEqual(openKey(forge, other.base64, other.password), sha1);
});

test('o APK sai assinado com ela, mesmo se os segredos foram colados com espaços', { skip }, () => {
  writeFileSync(
    path.join(folder, 'AndroidManifest.xml'),
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.exemplo.vazio"><uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36" /><application /></manifest>',
  );
  execFileSync(path.join(latest('build-tools'), 'aapt'), [
    'package', '-f', '-M', path.join(folder, 'AndroidManifest.xml'), '-I', path.join(latest('platforms'), 'android.jar'), '-F', path.join(folder, 'vazio.apk'),
  ]);
  const signed = sign(` ${key.base64}\n`, ` ${key.password}\n`);
  assert.equal(signed.status, 0, signed.stdout + signed.stderr);
  assert.equal(signed.stdout.trim(), openKey(forge, key.base64, key.password));
});

test('com a senha errada ou a chave cortada, diz o motivo sem mostrar a senha', { skip }, () => {
  for (const { status, stdout } of [sign(key.base64, 'senha-errada'), sign(key.base64.slice(0, 2000), key.password)]) {
    assert.equal(status, 1);
    assert.match(stdout, /APK_KEY_BASE64 ou APK_KEY_PASSWORD/);
    assert.ok(!stdout.includes('senha-errada') && !stdout.includes(key.password));
  }
});
