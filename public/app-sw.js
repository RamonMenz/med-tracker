// Deixa a Web abrir sem internet: guarda no navegador os arquivos do app, e só eles. Nenhuma conta, remédio ou
// resposta do Firebase passa por aqui; o que não é tratado abaixo segue direto para a rede.
//
// Registrado por src/features/offline/useOfflineApp.web.ts. Para desligá-lo, publique neste mesmo endereço um que
// apague os caches e chame `self.registration.unregister()`: remover o arquivo deixaria o antigo valendo em quem
// já abriu o app.

const CACHE = 'app';
const PAGE = '/';
const STATIC = '/_expo/static/';
/** Sinal fraco: depois disto vale a versão guardada, e a nova fica para a próxima abertura. */
const PAGE_WAIT_MS = 3000;

const isFrom = (response, type) =>
  response.ok && !response.redirected && (response.headers.get('content-type') ?? '').includes(type);
/** Arquivos que a página pede. O nome deles muda com o conteúdo. */
const filesOf = (html) => [...new Set(html.match(/\/_expo\/static\/[^"']+/g) ?? [])];

/** Guarda a página só depois dos arquivos dela. Falha se faltar algum: a publicação está pela metade. */
async function keepPage(response) {
  if (!isFrom(response, 'text/html')) return;
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const saved = await cache.match(PAGE);
  const savedHtml = saved ? await saved.text() : '';
  if (savedHtml === html) return;

  const previous = await cache.keys();
  const needed = filesOf(html);
  await cache.addAll(needed);
  await cache.put(PAGE, response);
  // Os da versão anterior ficam até a próxima troca: ela ainda pode estar abrindo, nesta aba ou em outra.
  const current = [...needed, ...filesOf(savedHtml)];
  const isOld = ({ url }) => new URL(url).pathname.startsWith(STATIC) && !current.includes(new URL(url).pathname);
  await Promise.all(previous.filter(isOld).map((request) => cache.delete(request)));
}

/** A rede tem prioridade, para uma versão nova valer já nesta abertura, se estiver completa. */
async function openPage(event) {
  const network = fetch(event.request);
  const kept = network.then((response) => keepPage(response.clone()));
  event.waitUntil(kept.catch(() => undefined));

  const saved = await caches.match(PAGE).catch(() => undefined);
  if (!saved) return network;
  const updated = kept.then(
    async () => ((await network).status >= 500 ? saved : network),
    // Sem espaço para guardar, a versão nova ainda abre pela rede: a pessoa não fica presa na antiga.
    (error) => (error.name === 'QuotaExceededError' ? network : saved),
  );
  return Promise.race([updated, new Promise((resolve) => { setTimeout(() => resolve(saved), PAGE_WAIT_MS); })]);
}

async function openStatic(event) {
  const saved = await caches.match(event.request).catch(() => undefined);
  if (saved) return saved;
  const response = await fetch(event.request);
  // Um arquivo que não existe mais pode voltar como a página do app.
  if (response.ok && !isFrom(response, 'text/html')) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => undefined));
  }
  return response;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(fetch(PAGE, { cache: 'no-cache' }).then(keepPage));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET' || origin !== self.location.origin) return;
  // Endereço com extensão é arquivo, como a política de privacidade, e não uma tela do app.
  if (event.request.mode === 'navigate' && !/\.\w+$/.test(pathname)) event.respondWith(openPage(event));
  else if (pathname.startsWith(STATIC)) event.respondWith(openStatic(event));
});
