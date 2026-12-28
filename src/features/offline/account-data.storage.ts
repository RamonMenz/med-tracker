import type AsyncStorage from '@react-native-async-storage/async-storage';

import { errorCode } from '@/lib/logger';
import { withTimeout } from '@/lib/with-timeout';

import { deviceStorage } from './device-storage';

const PREFIX = 'account/';
/** Se o armazenamento travar, o app segue sem ele. */
const STORAGE_TIMEOUT_MS = 3_000;

let queue: Promise<unknown> = Promise.resolve();
/** Enquanto uma operação vencida não termina, as outras falham na hora, em vez de somar esperas. */
let isStuck = false;

async function run<Result>(operation: () => Promise<Result>): Promise<Result> {
  if (isStuck) throw new Error('O armazenamento não responde.');
  const running = operation();
  try {
    return await withTimeout(running, STORAGE_TIMEOUT_MS);
  } catch (error) {
    if (errorCode(error) === 'timeout') {
      isStuck = true;
      const release = () => {
        isStuck = false;
      };
      running.then(release, release);
    }
    throw error;
  }
}

export const accountDataKey = (uid: string, name: string) => `${PREFIX}${uid}/${name}`;

/**
 * Dados da conta guardados no Android, uma operação por vez, na ordem dos pedidos: apagar tudo vem sempre depois de
 * uma gravação em andamento. Na Web, não faz nada e devolve `null`.
 */
export function withAccountStorage<Result>(
  operation: (storage: typeof AsyncStorage) => Promise<Result>,
): Promise<Result | null> {
  const storage = deviceStorage;
  if (storage === null) return Promise.resolve(null);
  const result = queue.then(() => run(() => operation(storage)));
  queue = result.catch(() => undefined);
  return result;
}

/** De todas as contas: o aparelho só guarda dados de uma por vez. */
export async function eraseAccountData(): Promise<void> {
  await withAccountStorage(async (storage) => {
    const keys = await storage.getAllKeys();
    await storage.multiRemove(keys.filter((key) => key.startsWith(PREFIX)));
  });
}
