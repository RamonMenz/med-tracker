import AsyncStorage from '@react-native-async-storage/async-storage';

import { logError } from '@/lib/logger';

/** O último fuso de que a pessoa sabe. Some ao sair: diz onde ela esteve. */
export const KNOWN_TIME_ZONE_KEY = 'known-time-zone';

/** `null`: ainda não há nenhum. `undefined`: não deu para ler, e o app não tem o que dizer. */
export async function readKnownTimeZone(): Promise<string | null | undefined> {
  try {
    return await AsyncStorage.getItem(KNOWN_TIME_ZONE_KEY);
  } catch (error) {
    logError('clock.readKnownTimeZone', error);
    return undefined;
  }
}

/** Sem gravar, o aviso volta na próxima abertura: não vale uma mensagem de erro. */
export async function writeKnownTimeZone(timeZone: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KNOWN_TIME_ZONE_KEY, timeZone);
  } catch (error) {
    logError('clock.writeKnownTimeZone', error);
  }
}

export const eraseKnownTimeZone = (): Promise<void> => AsyncStorage.removeItem(KNOWN_TIME_ZONE_KEY);
