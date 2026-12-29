import { Button } from '@/components/ui/Button';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Dialog } from '@/components/ui/Dialog';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import { Text } from '@/components/ui/Text';
import { useTakenAtQuestion } from '@/features/doses/useTakenAtQuestion';
import type { ExpectedDose } from '@/types/models';

export interface TakenAtDialogProps {
  /** Uma das doses do horário: a resposta vale para todas. */
  dose: ExpectedDose;
  /** Nome e quantidade de cada uma. */
  description: string;
  /** `null`: agora. */
  onAnswer: (takenAt: Date | null) => void;
  onCancel: () => void;
}

/** Monte só enquanto a pergunta estiver aberta: cada abertura começa do zero. */
export function TakenAtDialog({ dose, description, onAnswer, onCancel }: TakenAtDialogProps) {
  const { onTimeLabel, nowLabel, answerOnTime, answerNow, other, openOther } = useTakenAtQuestion(dose, onAnswer);

  return (
    <Dialog visible title="Quando você tomou?" onRequestClose={onCancel}>
      <Text>{description}</Text>
      <Button label={onTimeLabel} variant="secondary" onPress={answerOnTime} />
      <Button label={nowLabel} variant="secondary" onPress={answerNow} />
      {other === null ? (
        <Button label="Outro horário" variant="secondary" onPress={openOther} />
      ) : (
        <>
          {other.days === null ? null : (
            <OptionGroup label="Em que dia" role="radiogroup" error={other.errors.day}>
              {other.days.map(({ value, label, isSelected }) => (
                <Option key={value} role="radio" label={label} isSelected={isSelected} onPress={() => other.chooseDay(value)} />
              ))}
            </OptionGroup>
          )}
          <DateTimeField label="A que horas" mode="time" value={other.time} onChange={other.chooseTime} error={other.errors.time} />
          <Button label="Registrar" onPress={other.answer} />
        </>
      )}
      <Button label="Cancelar" variant="ghost" onPress={onCancel} />
    </Dialog>
  );
}
