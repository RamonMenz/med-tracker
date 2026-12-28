import '../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';

import { ThemePreferenceProvider } from '@/features/theme/ThemePreferenceProvider';
import { useColorScheme, usePalette } from '@/theme/useColorScheme';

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
      {/* O relógio e os ícones do Android ficam sobre o app: a cor deles segue o tema escolhido. */}
      <StatusBar barStyle={useColorScheme() === 'dark' ? 'light-content' : 'dark-content'} />
      {/* Sem a cor de fundo, o branco do sistema apareceria na troca de telas. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: usePalette().bg } }} />
    </>
  );
}
