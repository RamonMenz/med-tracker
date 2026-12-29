import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { useMedications } from '@/features/medications/MedicationsProvider';
import { refusalText } from '@/features/offline/refusal-text';

/** Gravações que o servidor recusou depois de a tela já ter mostrado a mudança (DEC-37 e DEC-48). */
export function RefusalNotice() {
  const { refusals, dismissRefusals } = useMedications();
  if (refusals.length === 0) return null;

  return (
    <Card>
      {[...new Set(refusals.map(refusalText))].map((message) => (
        <Feedback key={message} tone="notice" message={message} />
      ))}
      <Button label="Entendi" variant="secondary" onPress={dismissRefusals} />
    </Card>
  );
}
