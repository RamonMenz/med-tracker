import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useTimeZoneNotice } from '@/features/clock/useTimeZoneNotice';

export function TimeZoneNotice() {
  const { hasMoved, accept } = useTimeZoneNotice();
  if (!hasMoved) return null;

  return (
    <Card>
      <Feedback tone="notice" message="O fuso horário deste aparelho mudou." />
      <Text>
        Os horários dos seus remédios seguem a hora que ele mostra agora. Se tiver dúvida sobre o intervalo entre as doses, fale com o médico
        ou o farmacêutico.
      </Text>
      <Button label="Entendi" variant="secondary" onPress={() => void accept()} />
    </Card>
  );
}
