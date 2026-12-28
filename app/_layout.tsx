import '../global.css';

import { Stack } from 'expo-router';

import { Loading } from '@/components/ui/Loading';
import { SystemBars } from '@/components/ui/SystemBars';
import { SessionProvider, useSession } from '@/features/auth/SessionProvider';
import { useOfflineApp } from '@/features/offline/useOfflineApp';
import { ThemePreferenceProvider } from '@/features/theme/ThemePreferenceProvider';
import { usePalette } from '@/theme/useColorScheme';

export default function RootLayout() {
  useOfflineApp();

  return (
    <ThemePreferenceProvider>
      <SessionProvider>
        <SystemBars />
        <Screens />
      </SessionProvider>
    </ThemePreferenceProvider>
  );
}

function Screens() {
  const { user, isLoading } = useSession();
  const { bg } = usePalette();
  if (isLoading) return <Loading />;

  return (
    // Sem a cor de fundo, o branco do sistema apareceria na troca de telas.
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: bg } }}>
      <Stack.Protected guard={user !== null}>
        <Stack.Screen name="(app)/index" />
      </Stack.Protected>
      <Stack.Protected guard={user === null}>
        <Stack.Screen name="(auth)/sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
