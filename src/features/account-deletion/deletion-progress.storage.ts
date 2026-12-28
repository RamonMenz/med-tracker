import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

import { logError } from '@/lib/logger';

import { DELETION_STEPS } from './deletion-steps';

const deletionProgressSchema = z.object({ uid: z.string(), erased: z.array(z.enum(DELETION_STEPS)) });

export type DeletionProgress = z.infer<typeof deletionProgressSchema>;

/** Exclusão de conta que começou neste aparelho e ainda não terminou. */
export const DELETION_PROGRESS_KEY = 'account-deletion';

/** Se não puder ser lido, o marcador no servidor ainda diz que a exclusão começou. */
export async function readDeletionProgress(): Promise<DeletionProgress | null> {
  try {
    const stored = await AsyncStorage.getItem(DELETION_PROGRESS_KEY);
    return stored === null ? null : deletionProgressSchema.parse(JSON.parse(stored));
  } catch (error) {
    logError('accountDeletion.read', error);
    return null;
  }
}

export async function writeDeletionProgress(progress: DeletionProgress): Promise<void> {
  try {
    await AsyncStorage.setItem(DELETION_PROGRESS_KEY, JSON.stringify(progress));
  } catch (error) {
    logError('accountDeletion.write', error);
  }
}

export const eraseDeletionProgress = (): Promise<void> => AsyncStorage.removeItem(DELETION_PROGRESS_KEY);
