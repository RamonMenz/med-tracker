import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { REFUSAL_TEXT } from '@/features/medications/refusal-text';

/** Gravação que o servidor recusou depois de a tela já ter mostrado a mudança (DEC-37). */
export function RefusalNotice() {
  const { refusal, dismissRefusal } = useMedications();
  if (refusal === null) return null;

  return (
    <Card>
      <Feedback tone="notice" message={REFUSAL_TEXT[refusal]} />
      <Button label="Entendi" variant="secondary" onPress={dismissRefusal} />
    </Card>
  );
}
