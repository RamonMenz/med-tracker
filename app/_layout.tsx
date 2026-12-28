import '../global.css';

import { Stack } from 'expo-router';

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
  // Sem esta cor, o fundo claro do navegador apareceria na troca de telas.
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: usePalette().bg } }} />;
}
