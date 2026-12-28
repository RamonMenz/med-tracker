import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useSession } from '@/features/auth/SessionProvider';
import { addMedication } from '@/features/medications/medications.repo';
import { useMedications } from '@/features/medications/MedicationsProvider';
import type { ScheduleInput } from '@/types/models';

const SCHEDULE: Omit<ScheduleInput, 'medicationId'> = {
  kind: 'fixed',
  doseLabel: '1 comprimido',
  times: ['08:00'],
  weekdays: null,
  intervalHours: null,
  effectiveFrom: '2026-12-28T00:00',
  endDate: null,
};

/** Enquanto não há tela de cadastro (T-402). O workflow a copia para `app/(app)/` só no APK de teste. */
export default function TestMedicationsRoute() {
  const { user } = useSession();
  const { list } = useMedications();

  return (
    <Screen>
      <Text variant="title">Remédios de teste</Text>
      <Button
        label="Cadastrar"
        onPress={() => void addMedication(user?.uid ?? '', { name: 'Remédio de teste', note: null }, SCHEDULE)}
      />
      <Text>{`Fonte: ${list === null ? 'nenhuma' : list.isConfirmed ? 'servidor' : 'aparelho'}`}</Text>
      {[...(list?.medications ?? []), ...(list?.schedules ?? [])].map((item) => (
        <Text key={item.id}>
          {`${'name' in item ? 'Remédio' : 'Agenda'}: ${item.isPending ? 'esperando envio' : 'enviado'}`}
        </Text>
      ))}
    </Screen>
  );
}
