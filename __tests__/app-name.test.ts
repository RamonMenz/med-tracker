import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { APP_NAME } from '@/lib/app-info';

const ROOT = join(__dirname, '..');
const TEXT_FILE = /\.(tsx?|js|html|json|xml|kt)$/;
/** Também acusa o nome provisório, para nenhum texto ficar com ele depois da troca. */
const PROVISIONAL_NAME = /med[\s-]?tracker/i;

function listFiles(path: string): string[] {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return TEXT_FILE.test(path) ? [path] : [];
  return readdirSync(path).flatMap((name) => listFiles(join(path, name)));
}

function writesName(text: string): boolean {
  return PROVISIONAL_NAME.test(text) || text.toLowerCase().includes(APP_NAME.toLowerCase());
}

test('nenhum arquivo do app escreve o nome à mão: ele vem do app.json', () => {
  const files = ['app', 'src', 'public', 'native-modules', 'app.config.ts'].flatMap((path) => listFiles(join(ROOT, path)));
  expect(files.length).toBeGreaterThan(3);

  const offenders = files.filter((file) => writesName(readFileSync(file, 'utf8')));

  expect(offenders.map((file) => relative(ROOT, file))).toEqual([]);
});
