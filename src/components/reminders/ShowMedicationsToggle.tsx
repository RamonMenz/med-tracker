import { View } from 'react-native';

import { Feedback } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { Toggle } from '@/components/ui/Toggle';
import { useReminderControls } from '@/features/reminders/useReminderControls';

/** Nome e quantidade no aviso (RF-35). */
export function ShowMedicationsToggle() {
  const { current, isBusy, message, setShowsMedications } = useReminderControls();

  return (
    <View>
      <Toggle
        label="Mostrar os remédios na notificação"
        value={current.showsMedications}
        disabled={isBusy}
        onChange={(isOn) => void setShowsMedications(isOn)}
      />
      <Text variant="caption">O nome e a quantidade podem aparecer na tela bloqueada. Desligado, o aviso diz só a hora.</Text>
      {message ? <Feedback tone="notice" message={message} /> : null}
    </View>
  );
}
