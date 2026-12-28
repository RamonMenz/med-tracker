/**
 * Único lugar que usa o console, e só em desenvolvimento. Registra onde falhou e o tipo do erro.
 * Nunca a mensagem: ela pode trazer nome de remédio ou outro dado da pessoa.
 */
export function logError(scope: string, error: unknown): void {
  if (!__DEV__) return;
  // eslint-disable-next-line no-console
  console.error(`[${scope}] ${errorKind(error)}`);
}

function errorKind(error: unknown): string {
  if (!(error instanceof Error)) return 'erro desconhecido';
  return 'code' in error && typeof error.code === 'string' ? error.code : error.name;
}
