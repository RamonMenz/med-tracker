import { useSession } from '@/features/auth/SessionProvider';
import { useOnboarding } from '@/features/onboarding/OnboardingProvider';
import { useConsent } from '@/features/privacy/ConsentProvider';

/**
 * A tela a que a pessoa tem direito agora, ou `null` enquanto o aparelho não diz. As telas públicas voltam
 * para ela, e não para `/`: um pedido de tela protegida é ignorado em silêncio, e o botão pareceria quebrado.
 */
export function useEntry(): '/sign-in' | '/consent' | '/onboarding' | '/' | null {
  const session = useSession();
  const consent = useConsent();
  const onboarding = useOnboarding();

  if (session.isLoading || consent.isLoading || onboarding.isLoading) return null;
  if (session.user === null) return '/sign-in';
  // Antes da apresentação: ela convida a cadastrar remédios, e isso depende da autorização.
  if (!consent.hasConsent) return '/consent';
  return onboarding.isSeen ? '/' : '/onboarding';
}
