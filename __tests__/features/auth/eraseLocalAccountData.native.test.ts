import AsyncStorage from '@react-native-async-storage/async-storage';

import { eraseLocalAccountData } from '@/features/auth/eraseLocalAccountData';
import { KNOWN_TIME_ZONE_KEY } from '@/features/clock/known-time-zone.storage';
import { clearDeviceReminders } from '@/features/reminders/device-reminders';
import { REMINDER_PREFERENCES_KEY } from '@/features/reminders/reminder-preferences.storage';
import { clearSavedCsv } from '@/lib/file';
import { replaceFirestore } from '@/services/firebase';

const storedKeys = async () => [...(await AsyncStorage.getAllKeys())].sort();

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.multiSet([
    ['account/pessoa/unsent/1', '[]'],
    ['account/pessoa/confirmed/medications', '[]'],
    ['tema-de-teste', 'dark'],
    // Quem entrar depois escolhe por si.
    [REMINDER_PREFERENCES_KEY, '{}'],
    [KNOWN_TIME_ZONE_KEY, 'America/Sao_Paulo'],
  ]);
});

test('apaga a fila e a cópia da conta, só depois de encerrar o banco, e deixa o que não é dela', async () => {
  jest.mocked(replaceFirestore).mockImplementationOnce(async () => {
    expect(await storedKeys()).toHaveLength(3);
  });
  await eraseLocalAccountData();
  expect(replaceFirestore).toHaveBeenCalledWith({ eraseLocalCopy: true });
  expect(await storedKeys()).toEqual(['tema-de-teste']);
  // Os arquivos exportados também têm dados da conta.
  expect(clearSavedCsv).toHaveBeenCalled();
  // Os avisos citam os remédios.
  expect(clearDeviceReminders).toHaveBeenCalled();
});
