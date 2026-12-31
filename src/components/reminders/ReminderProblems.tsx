import { Button } from '@/components/ui/Button';
import { Feedback } from '@/components/ui/Feedback';
import { useReminders } from '@/features/reminders/RemindersProvider';
import { useReminderControls } from '@/features/reminders/useReminderControls';

/** Por que os avisos podem não tocar, cada motivo com o que fazer (RF-36). */
export function ReminderProblems() {
  const { access, hasFailed, check } = useReminders();
  const { current, isBusy, message, allowNotifications } = useReminderControls();

  return (
    <>
      {current.isOn && access?.isBlocked ? (
        <>
          <Feedback tone="notice" message="Os lembretes não vão tocar: as notificações deste app estão bloqueadas no celular." />
          <Button label="Permitir notificações" loading={isBusy} onPress={() => void allowNotifications()} />
        </>
      ) : null}
      {hasFailed ? (
        <>
          <Feedback
            tone="notice"
            message={
              current.isOn
                ? 'Parte dos lembretes não pôde ser agendada neste celular e não vai tocar.'
                : 'Os lembretes estão desligados, mas parte deles não pôde ser tirada deste celular e ainda pode tocar.'
            }
          />
          <Button label="Tentar de novo" variant="secondary" onPress={() => void check()} />
        </>
      ) : null}
      {message ? <Feedback tone="notice" message={message} /> : null}
    </>
  );
}
