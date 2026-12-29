import { z } from 'zod';

import { parseDatedJson } from '@/lib/dated-json';
import { logError } from '@/lib/logger';

import { accountDataKey, withAccountStorage } from './account-data.storage';

/**
 * O que o servidor já confirmou, para o Android mostrar ao abrir sem internet: o SDK esquece tudo ao fechar.
 * O que ainda não subiu fica em unsent-writes.ts.
 */

const copySchema = z.array(z.looseObject({ id: z.string() }));
export type CopiedDocument = z.infer<typeof copySchema>[number];

const keyOf = (uid: string, collection: string) => accountDataKey(uid, `confirmed/${collection}`);

/** `null`: este aparelho ainda não tem cópia, ou ela não pôde ser lida. */
export async function readConfirmedCopy(uid: string, collection: string): Promise<CopiedDocument[] | null> {
  try {
    const content = await withAccountStorage((storage) => storage.getItem(keyOf(uid, collection)));
    return content === null ? null : copySchema.parse(parseDatedJson(content));
  } catch (error) {
    logError('offline.readCopy', error);
    return null;
  }
}

/** Se falhar, vale a cópia anterior. */
export async function writeConfirmedCopy(uid: string, collection: string, documents: { id: string }[]): Promise<void> {
  try {
    await withAccountStorage((storage) => storage.setItem(keyOf(uid, collection), JSON.stringify(documents)));
  } catch (error) {
    logError('offline.writeCopy', error);
  }
}
