import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { groupMedications } from '@/features/medications/medication-groups';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { useReminders } from '@/features/reminders/RemindersProvider';
import { useReminderControls } from '@/features/reminders/useReminderControls';

import { ShowMedicationsToggle } from './ShowMedicationsToggle';

/** O convite para ligar os lembretes, até a primeira resposta (RF-30). Só com um remédio que tenha horário. */
export function ReminderInvite() {
  const now = useLocalNow();
  const { list } = useMedications();
  const { preferences, access } = useReminders();
  const { isBusy, message, turnOn, turnOff } = useReminderControls();
  const [isJustOn, setIsJustOn] = useState(false);
  // A confirmação some quando a pessoa sai da tela.
  useFocusEffect(useCallback(() => () => setIsJustOn(false), []));

  if (isJustOn) {
    return (
      <Feedback
        tone="success"
        message={access?.canBeLate ? 'Lembretes ligados. Eles podem atrasar: em Ajustes, veja como evitar.' : 'Lembretes ligados. Para mudar, abra Ajustes.'}
      />
    );
  }
  if (preferences?.isOn !== null || list === null) return null;
  const { inUse, upcoming } = groupMedications(list, now);
  if (![...inUse, ...upcoming].some(({ use }) => use.stage !== 'unknown' && use.schedule.kind === 'fixed')) return null;

  return (
    <Card>
      <Text variant="section">Quer receber lembretes?</Text>
      <Text>O celular avisa na hora de cada remédio. O Android vai pedir a sua permissão.</Text>
      <ShowMedicationsToggle />
      {message ? <Feedback tone="notice" message={message} /> : null}
      <Button label="Ligar lembretes" loading={isBusy} onPress={() => void turnOn().then(setIsJustOn)} />
      <Button label="Agora não" variant="ghost" disabled={isBusy} onPress={() => void turnOff()} />
    </Card>
  );
}
