import '../global.css';

import { type ErrorBoundaryProps, Stack } from 'expo-router';

import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { Loading } from '@/components/ui/Loading';
import { SystemBars } from '@/components/ui/SystemBars';
import { AccountDeletionProvider } from '@/features/account-deletion/AccountDeletionProvider';
import { SessionProvider } from '@/features/auth/SessionProvider';
import { useEntry } from '@/features/entry/useEntry';
import { useClearSavedExports } from '@/features/export/useClearSavedExports';
import { useOfflineApp } from '@/features/offline/useOfflineApp';
import { OnboardingProvider } from '@/features/onboarding/OnboardingProvider';
import { ConsentProvider } from '@/features/privacy/ConsentProvider';
import { ThemePreferenceProvider } from '@/features/theme/ThemePreferenceProvider';
import { usePalette } from '@/theme/useColorScheme';

export default function RootLayout() {
  useOfflineApp();
  useClearSavedExports();

  return (
    <ThemePreferenceProvider>
      <SessionProvider>
        <ConsentProvider>
          <AccountDeletionProvider>
            <OnboardingProvider>
              <SystemBars />
              <Screens />
            </OnboardingProvider>
          </AccountDeletionProvider>
        </ConsentProvider>
      </SessionProvider>
    </ThemePreferenceProvider>
  );
}

/**
 * Entra no lugar de tudo o que está acima, provedores inclusive. O do tema volta aqui porque a falha pode ter vindo
 * antes de a escolha ser aplicada, e a Web ficaria clara num aparelho escuro.
 */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return (
    <ThemePreferenceProvider>
      <SystemBars />
      <ErrorScreen {...props} />
    </ThemePreferenceProvider>
  );
}

function Screens() {
  const entry = useEntry();
  const { bg } = usePalette();
  if (entry === null) return <Loading />;

  return (
    // Sem a cor de fundo, o branco do sistema apareceria na troca de telas.
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: bg } }}>
      {/* Tela nova entra em (app): fora dele, abriria por link sem conta e sem autorização. */}
      <Stack.Protected guard={entry === '/'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={entry === '/onboarding'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={entry === '/consent'}>
        <Stack.Screen name="consent" />
      </Stack.Protected>
      <Stack.Protected guard={entry === '/delete-account'}>
        <Stack.Screen name="delete-account" />
      </Stack.Protected>
      <Stack.Protected guard={entry === '/sign-in'}>
        <Stack.Screen name="(auth)/sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
