import vercel from '../vercel.json';

/** O formato da Vercel, sem parâmetros com nome, já é o de uma expressão regular. */
const matches = (source: string, address: string) => new RegExp(`^${source}$`).test(address);
const opensApp = (address: string) => vercel.rewrites.some(({ source }) => matches(source, address));
/** A Vercel soma os cabeçalhos de todas as regras que servem para o endereço. Se um se repete, vale o último. */
const headersOf = (address: string) =>
  Object.fromEntries(
    vercel.headers.filter(({ source }) => matches(source, address)).flatMap(({ headers }) => headers.map(({ key, value }) => [key, value])),
  );

it.each(['/', '/history', '/medications/A', '/slot/2026-12-31/0800', '/day/2026-12-31'])('%s abre o app', (address) => {
  expect(opensApp(address)).toBe(true);
});

// Um arquivo que não existe mais precisa dar erro: a página do app no lugar dele quebraria quem está na versão anterior.
it.each(['/app-sw.js', '/_expo/static/js/web/entry-0a1b.js', '/favicon.ico', '/conferencia/index.html', '/conferencia/config.json', '/chave/index.html'])(
  '%s é arquivo',
  (address) => expect(opensApp(address)).toBe(false),
);

it('só main e staging publicam, e o arquivo que guarda o app nunca fica preso no navegador', () => {
  expect(vercel.git.deploymentEnabled).toEqual({ '**': false, main: true, staging: true });
  expect(headersOf('/app-sw.js')).toMatchObject({ 'Cache-Control': 'no-cache, no-store, must-revalidate' });
});

it.each(['/', '/day/2026-12-31', '/app-sw.js', '/_expo/static/js/web/entry-0a1b.js', '/conferencia/index.html', '/chave/index.html'])(
  '%s não abre dentro de outro site, e o navegador não adivinha o tipo do arquivo',
  (address) =>
    expect(headersOf(address)).toMatchObject({
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
    }),
);
