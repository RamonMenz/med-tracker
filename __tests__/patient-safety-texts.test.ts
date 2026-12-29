import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';

// Lê todo texto escrito no código, e não só o que cada teste de tela mostra: um aviso raro também conta.

const ROOT = join(__dirname, '..');
const PLACES = ['app', 'src', 'public', 'native-modules', 'app.json'];

/** O que o app nunca diz (spec §4). Sem acentos e em minúsculas, como `plain` deixa o texto. */
const FORBIDDEN: Record<string, RegExp[]> = {
  'SEG-01: sugere remédio, quantidade ou horário': [/\bsuger(e|imos|ido|ida)\b/, /\bsugest(ao|oes)\b/, /\brecomend/],
  'SEG-02: afirma que a dose não foi tomada': [
    /\bnao (foi |foram )?(tomou|tomada|tomadas|tomaram)\b/, /\bdeixou de tomar\b/, /\bdoses? (perdid|esquecid|atrasad|faltante)/, /\bperdeu\b/, /\bfaltou\b/,
  ],
  'SEG-03: orienta o que fazer com a dose': [
    /\b(tome|pule|dobre|compense|tomar em dobro|dose dupla)\b/, /\b(deve|deveria|precisa|pode|melhor|ideal e) (nao )?(tomar|pular|dobrar|esperar|compensar)\b/,
  ],
  'SEG-05: alarma, culpa ou premia': [
    /\b(atencao|cuidado|perigo|perigos[oa]|alerta|urgente|grave|risco)\b/, /\besquec(eu|ida|ido|imento)\b/, /\bculpa\b/, /\b(esta|esteja|remedios?|doses?) atrasad[oa]s?\b/,
    /\b(parabens|muito bem|otimo|excelente|continue assim|conquista|recorde)\b/, /\bdias seguidos\b/, /\bsequencia de dias\b/, /[a-z]!(\s|$)/,
  ],
  'SEG-06: diz se já pode tomar de novo': [/\bja pode\b/, /\bpode tomar\b/, /\bseguro tomar\b/, /\bintervalo minimo\b/, /\bdose maxima\b/],
  'SEG-11: dá nota ou percentual': [/\badesao\b/, /\baderencia\b/, /\bpontuacao\b/, /\bsua (meta|nota)\b/, /\d ?% (das|de|dos)\b/],
};

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').toLowerCase();
const brokenRules = (text: string) =>
  Object.entries(FORBIDDEN).flatMap(([rule, patterns]) => (patterns.some((pattern) => pattern.test(plain(text))) ? [rule] : []));

function listFiles(path: string): string[] {
  if (!existsSync(path)) return [];
  return statSync(path).isDirectory() ? readdirSync(path).flatMap((name) => listFiles(join(path, name))) : [path];
}

/** Os textos de um arquivo de código, sem os comentários. O que muda de valor vira "…". */
function textsOfCode(file: string, content: string): string[] {
  const texts: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) texts.push(node.text);
    if (ts.isTemplateExpression(node)) texts.push([node.head.text, ...node.templateSpans.map(({ literal }) => literal.text)].join('…'));
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true));
  return texts;
}

function textsOf(file: string): string[] {
  const content = readFileSync(file, 'utf8');
  if (/\.[jt]sx?$/.test(file)) return textsOfCode(file, content);
  if (/\.kt$/.test(file)) return [...content.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map(([, text]) => text ?? '');
  return /\.(html|xml|json)$/.test(file) ? content.replace(/<!--[\s\S]*?-->/g, '').split('\n') : [];
}

test('nenhum texto do app diz o que a segurança do paciente proíbe', () => {
  const files = PLACES.flatMap((place) => listFiles(join(ROOT, place)));
  const found = files.flatMap((file) =>
    textsOf(file).flatMap((text) => brokenRules(text).map((rule) => `${relative(ROOT, file)}: "${text.trim()}" (${rule})`)),
  );
  expect(found).toEqual([]);
});

test('todas as telas entram na conferência', () => {
  const screens = listFiles(join(ROOT, 'app')).filter((file) => !file.endsWith('_layout.tsx'));
  expect(screens.length).toBeGreaterThan(10);
  expect(screens.filter((file) => !textsOf(file).some((text) => /\p{L}{3}/u.test(text)))).toEqual([]);
});

it.each([
  // Os da lista da spec (§4.1).
  'Você esqueceu', 'Dose esquecida', 'Você perdeu a dose', 'Tome agora', 'Dobre', 'Compense', 'Dose máxima', 'É seguro tomar', 'Atenção', 'Perigo', 'Alerta',
  'Você não tomou o Remédio A', 'A dose não foi tomada', 'Dose perdida', 'Pule esta dose', 'Você pode tomar de novo', 'Você deve tomar às 8h',
  'Dose atrasada', 'Você está atrasado', 'Parabéns', 'Tudo certo!', '5 dias seguidos', 'Sua adesão', '80% das doses', 'Dose sugerida', 'Já pode',
])('acusa "%s"', (text) => {
  expect(brokenRules(text)).not.toEqual([]);
});

it.each(['Sem registro', 'Tomei', 'Pular', 'Quando você tomou?', '2 h 12 min depois do horário', 'Hora em que tomou', 'Nada foi salvo. Falta conferir: nome.'])(
  'aceita "%s"',
  (text) => {
    expect(brokenRules(text)).toEqual([]);
  },
);

it('lê o texto de cada forma de escrever na tela, e não os comentários', () => {
  const code = "// comentário\nimport x from 'modulo';\nconst a = <Text label=\"um\">dois {`três ${x} quatro`}{'cinco'}</Text>;";
  expect(textsOfCode('exemplo.tsx', code).map((text) => text.trim())).toEqual(['um', 'dois', 'três … quatro', 'cinco']);
});
