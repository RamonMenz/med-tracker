import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import type { ThemePreference } from '@/features/theme/theme-preference.storage';
import { useThemePreference } from '@/features/theme/ThemePreferenceProvider';

/** "Automático", e não "Sistema", como no Aferi: é a palavra que pessoas idosas conhecem. */
const LABELS: Record<ThemePreference, string> = { system: 'Automático', light: 'Claro', dark: 'Escuro' };
/** Com zoom de 200%, a palavra não cabe inteira: o hífen só aparece se ela precisar se dividir. */
const BREAKABLE = { ...LABELS, system: 'Auto\u00ADmático' };

export function ThemeSettings() {
  const { preference, setPreference } = useThemePreference();

  return (
    <OptionGroup label="Tema" role="radiogroup">
      {(Object.keys(LABELS) as ThemePreference[]).map((theme) => (
        <Option key={theme} role="radio" label={BREAKABLE[theme]} accessibilityLabel={LABELS[theme]} isSelected={preference === theme} onPress={() => setPreference(theme)} />
      ))}
    </OptionGroup>
  );
}
