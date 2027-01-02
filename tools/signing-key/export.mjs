// Na Vercel, põe a página que cria a chave do APK junto do app de teste, em /chave/index.html. Em produção, não.
import { copyFile, mkdir } from 'node:fs/promises';

if (process.env.VERCEL_ENV === 'production') {
  process.stdout.write('Produção: a página da chave fica de fora.\n');
} else {
  const here = (name) => new URL(name, import.meta.url);
  const folder = here('../../dist/chave/');
  await mkdir(folder, { recursive: true });
  for (const name of ['index.html', 'page.js', 'key.js']) await copyFile(here(name), new URL(name, folder));
  await copyFile(here('../../node_modules/node-forge/dist/forge.min.js'), new URL('forge.js', folder));
  process.stdout.write('Página da chave: /chave/index.html\n');
}
