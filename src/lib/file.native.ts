import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { logError } from './logger';

/** O Android não conta se a pessoa escolheu um destino ou desistiu. */
export const SAVED_MESSAGE: string | null = null;

/** A lista de destinos fecha antes de o outro app terminar de ler. */
export const KEEP_FOR_MS = 5 * 60_000;

const folder = () => new Directory(Paths.cache, 'exportacoes');

function erase(directory: Directory): void {
  if (directory.exists) directory.delete();
}

function eraseQuietly(directory: Directory): void {
  try {
    erase(directory);
  } catch (error) {
    // O que sobrar é apagado na próxima abertura do app.
    logError('export.erase', error);
  }
}

/** Grava no cache, compartilha e apaga: só fica a cópia que a pessoa escolheu guardar. */
export async function saveCsv(name: string, csv: string): Promise<void> {
  // Uma pasta por exportação: apagar uma não alcança outra que ainda está sendo lida.
  const own = new Directory(folder(), String(Date.now()));
  try {
    own.create({ intermediates: true });
    const file = new File(own, name);
    file.write(csv);
    await shareAsync(file.uri, { mimeType: 'text/csv' });
  } catch (error) {
    eraseQuietly(own);
    throw error;
  }
  setTimeout(() => eraseQuietly(own), KEEP_FOR_MS);
}

/** Apaga todas as cópias, também as de quando o app foi fechado antes da hora. */
export async function clearSavedCsv(): Promise<void> {
  erase(folder());
}
