import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { Toggle } from '@/components/ui/Toggle';
import { REMINDERS_NOTICE } from '@/features/onboarding/reminders-notice';
import { HAS_REMINDERS } from '@/features/reminders/device-reminders';
import { useReminders } from '@/features/reminders/RemindersProvider';
import { useReminderControls } from '@/features/reminders/useReminderControls';

import { ReminderProblems } from './ReminderProblems';
import { ShowMedicationsToggle } from './ShowMedicationsToggle';

/** Os lembretes em Ajustes. Na Web, só a explicação de que eles são do celular (RF-38). */
export function ReminderSettings() {
  const { preferences, isUnreadable, access } = useReminders();
  const { current, isBusy, message, turnOn, turnOff, allowExactAlarms } = useReminderControls();
  if (!HAS_REMINDERS) return <Text>{REMINDERS_NOTICE}</Text>;
  if (preferences === null && !isUnreadable) return <Text accessibilityLiveRegion="polite">Carregando…</Text>;

  return (
    <>
      {isUnreadable ? (
        <Feedback tone="notice" message="Não foi possível ler o que você tinha escolhido, e os lembretes ficaram como estavam. Escolha de novo." />
      ) : null}
      <Toggle
        label="Lembretes neste celular"
        value={current.isOn === true}
        disabled={isBusy}
        onChange={(isOn) => void (isOn ? turnOn() : turnOff())}
      />
      <ShowMedicationsToggle />
      <ReminderProblems />
      {current.isOn && access?.canBeLate ? (
        <>
          <Feedback tone="notice" message="Os lembretes podem atrasar: falta permitir alarmes e lembretes no Android." />
          <Button label="Permitir alarmes" variant="secondary" disabled={isBusy} onPress={() => void allowExactAlarms()} />
        </>
      ) : null}
      {message ? <Feedback tone="notice" message={message} /> : null}
      <Text>{REMINDERS_NOTICE}</Text>
      <Text>Se você forçar a parada do app nas configurações do Android, os avisos param até o app ser aberto de novo.</Text>
    </>
  );
}
