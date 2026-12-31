// Abre neste computador a página que confere o projeto Firebase de teste (T-704). Uso: ver README.md.
import { createServer } from 'node:http';

import { FILES } from './files.mjs';

const PORT = 8097;

createServer(async (request, response) => {
  const [type, read] = FILES[request.url] ?? [];
  if (!read) return response.writeHead(404).end();
  try {
    const content = await read();
    return response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(content);
  } catch {
    return response.writeHead(500).end('Rode `npm ci` antes.');
  }
}).listen(PORT, '127.0.0.1', () => process.stdout.write(`Abra http://localhost:${PORT} no Chrome. Para encerrar, Ctrl+C.\n`));
