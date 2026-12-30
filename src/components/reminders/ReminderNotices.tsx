import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { HAS_REMINDERS } from '@/features/reminders/device-reminders';
import { useReminders } from '@/features/reminders/RemindersProvider';

import { ReminderInvite } from './ReminderInvite';
import { ReminderProblems } from './ReminderProblems';

/** O que Hoje e a lista de remédios dizem sobre os lembretes. Nada, se está tudo certo. */
export function ReminderNotices() {
  const { hasFailed, preferences, access, isPhoneBehind, setIsPhoneBehind } = useReminders();

  if (!HAS_REMINDERS) {
    if (!isPhoneBehind) return null;
    return (
      <Card>
        <Feedback tone="notice" message="No celular, os lembretes só mudam quando você abrir o app nele." />
        <Button label="Entendi" variant="secondary" onPress={() => setIsPhoneBehind(false)} />
      </Card>
    );
  }
  const hasProblem = hasFailed || (preferences?.isOn === true && access?.isBlocked === true);
  if (!hasProblem) return <ReminderInvite />;
  return (
    <Card>
      <ReminderProblems />
    </Card>
  );
}
