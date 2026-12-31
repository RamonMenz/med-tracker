import { eraseKnownTimeZone } from '@/features/clock/known-time-zone.storage';
import { eraseAccountData } from '@/features/offline/account-data.storage';
import { eraseAcceptedConsent } from '@/features/privacy/accepted-consent.storage';
import { clearDeviceReminders } from '@/features/reminders/device-reminders';
import { eraseReminderPreferences } from '@/features/reminders/reminder-preferences.storage';
import { clearSavedCsv } from '@/lib/file';
import { replaceFirestore } from '@/services/firebase';

/** Tudo o que este aparelho guarda de uma conta. Dado local novo da conta é apagado aqui. */
export async function eraseLocalAccountData(): Promise<void> {
  // Primeiro: é o que continuaria aparecendo na tela depois de a conta sair.
  await clearDeviceReminders();
  await eraseReminderPreferences();
  await eraseKnownTimeZone();
  await replaceFirestore({ eraseLocalCopy: true });
  // Depois de encerrar o banco: nada mais chega para ser guardado.
  await eraseAccountData();
  await clearSavedCsv();
  // Por último: se algo acima falhar, a próxima conta a entrar ainda sabe que há dados de outra.
  await eraseAcceptedConsent();
}
