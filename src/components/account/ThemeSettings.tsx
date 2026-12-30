import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import type { ThemePreference } from '@/features/theme/theme-preference.storage';
import { useThemePreference } from '@/features/theme/ThemePreferenceProvider';

const LABELS: Record<ThemePreference, string> = { system: 'Automático', light: 'Claro', dark: 'Escuro' };

export function ThemeSettings() {
  const { preference, setPreference } = useThemePreference();

  return (
    <OptionGroup label="Tema" role="radiogroup" isInline>
      {(Object.keys(LABELS) as ThemePreference[]).map((theme) => (
        <Option key={theme} role="radio" label={LABELS[theme]} isSelected={preference === theme} onPress={() => setPreference(theme)} />
      ))}
    </OptionGroup>
  );
}
