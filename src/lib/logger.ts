/**
 * Único lugar que usa o console, e só em desenvolvimento. Registra onde falhou e o tipo do erro.
 * Nunca a mensagem: ela pode trazer nome de remédio ou outro dado da pessoa.
 */
export function logError(scope: string, error: unknown): void {
  if (!__DEV__) return;
  // eslint-disable-next-line no-console
  console.error(`[${scope}] ${errorKind(error)}`);
}

/** Código do erro, como `auth/popup-blocked`, se houver. */
export function errorCode(error: unknown): string | null {
  return error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : null;
}

function errorKind(error: unknown): string {
  if (!(error instanceof Error)) return 'erro desconhecido';
  return errorCode(error) ?? error.name;
}
