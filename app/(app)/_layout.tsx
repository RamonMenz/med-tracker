import { Stack } from 'expo-router';

import { DosesProvider } from '@/features/doses/DosesProvider';
import { MedicationsProvider } from '@/features/medications/MedicationsProvider';
import { RemindersProvider } from '@/features/reminders/RemindersProvider';
import { useOpenTappedReminder } from '@/features/reminders/useOpenTappedReminder';
import { usePalette } from '@/theme/useColorScheme';

/** Só com conta, autorização e apresentação vista: quem confere é o app/_layout.tsx. */
export default function AppLayout() {
  useOpenTappedReminder();

  return (
    <MedicationsProvider>
      <DosesProvider>
        <RemindersProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: usePalette().bg } }} />
        </RemindersProvider>
      </DosesProvider>
    </MedicationsProvider>
  );
}
