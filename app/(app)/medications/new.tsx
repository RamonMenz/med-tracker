import { MedicationForm } from '@/components/med/MedicationForm';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { useNewMedication } from '@/features/medications/useNewMedication';
import { useReturnTo } from '@/features/navigation/useReturnTo';

export { ErrorScreen as ErrorBoundary } from '@/components/ui/ErrorScreen';

export default function NewMedicationRoute() {
  const leave = useReturnTo('/medications');
  const today = useLocalNow().slice(0, 10);
  const { form, save } = useNewMedication();

  async function handleSave() {
    if (await save()) leave();
  }

  return (
    <Screen>
      <Text variant="title">Novo remédio</Text>
      <MedicationForm form={form} today={today} schedule={{ hasStart: true }} onSave={() => void handleSave()} onCancel={leave} />
    </Screen>
  );
}
