import vercel from '../vercel.json';

/** O formato da Vercel, sem parâmetros com nome, já é o de uma expressão regular. */
const matches = (source: string, address: string) => new RegExp(`^${source}$`).test(address);
const opensApp = (address: string) => vercel.rewrites.some(({ source }) => matches(source, address));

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
  expect(vercel.headers.find(({ source }) => matches(source, '/app-sw.js'))?.headers).toEqual([
    { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
  ]);
});
