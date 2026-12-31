// Na Vercel, põe a página da T-704 junto do app de teste, em /conferencia/index.html. Em produção, não.
import { mkdir, writeFile } from 'node:fs/promises';

if (process.env.VERCEL_ENV === 'production') {
  process.stdout.write('Produção: a página de conferência fica de fora.\n');
} else {
  const { FILES } = await import('./files.mjs');
  const folder = new URL('../../dist/conferencia/', import.meta.url);
  await mkdir(folder, { recursive: true });
  for (const [address, [, read]] of Object.entries(FILES)) {
    await writeFile(new URL(address === '/' ? 'index.html' : `.${address}`, folder), await read());
  }
  process.stdout.write('Página de conferência: /conferencia/index.html\n');
}
