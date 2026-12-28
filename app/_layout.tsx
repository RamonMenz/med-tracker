import '../global.css';

import { Stack } from 'expo-router';

import { SystemBars } from '@/components/ui/SystemBars';
import { ThemePreferenceProvider } from '@/features/theme/ThemePreferenceProvider';
import { usePalette } from '@/theme/useColorScheme';

export default function RootLayout() {
  return (
    <ThemePreferenceProvider>
      <Screens />
    </ThemePreferenceProvider>
  );
}

function Screens() {
  return (
    <>
      <SystemBars />
      {/* Sem a cor de fundo, o branco do sistema apareceria na troca de telas. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: usePalette().bg } }} />
    </>
  );
}
