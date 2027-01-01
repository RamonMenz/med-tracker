// Confere se o APK pede só as permissões que o app usa: uma biblioteca nova pode trazer outras sem avisar.
// Uso: node tools/check-apk-permissions.mjs <arquivo.apk>
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

/** As mesmas do plano, 3.6, que diz para que serve cada uma. */
const USED = [
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.INTERNET',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
];
/** O AndroidX cria uma só deste app, para outros não mandarem mensagens a ele. */
const OWN = /\.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION$/;

const report = (line) => process.stdout.write(`${line}\n`);

const tools = path.join(process.env.ANDROID_HOME, 'build-tools');
const latest = readdirSync(tools).sort(new Intl.Collator('en', { numeric: true }).compare).at(-1);
const dump = execFileSync(path.join(tools, latest, 'aapt'), ['dump', 'permissions', process.argv[2]], { encoding: 'utf8' });
const asked = [...new Set([...dump.matchAll(/^uses-permission[^:]*: name='([^']+)'/gm)].map(([, name]) => name))].sort();

report(asked.join('\n'));
const extra = asked.filter((name) => !USED.includes(name) && !OWN.test(name));
const missing = USED.filter((name) => !asked.includes(name));
if (extra.length > 0) report(`::error::Permissões que o app não deveria pedir: ${extra.join(', ')}`);
if (missing.length > 0) report(`::error::Permissões que faltam: ${missing.join(', ')}`);
process.exitCode = extra.length + missing.length > 0 ? 1 : 0;
