import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Feedback } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import { Text } from '@/components/ui/Text';
import { useCorrectDose } from '@/features/doses/useCorrectDose';
import { describeDay } from '@/lib/calendar';
import type { Dose } from '@/types/models';

export interface CorrectDoseFormProps {
  dose: Dose;
  onDone: () => void;
  onErased: () => void;
}

/** Use com `key={dose.id}`: o formulário é de um registro só. */
export function CorrectDoseForm({ dose, onDone, onErased }: CorrectDoseFormProps) {
  const { draft, errors, isSaving, message, change, save, erase } = useCorrectDose(dose);
  const [isAsking, setIsAsking] = useState(false);
  const { medicationName, doseLabel, day, slotTime } = dose;

  async function handleSave() {
    if (await save()) onDone();
  }

  async function handleErase() {
    const isErased = await erase();
    setIsAsking(false);
    if (isErased) onErased();
  }

  return (
    <>
      <Card>
        <Text variant="section">{medicationName}</Text>
        <Text variant="label">{doseLabel}</Text>
        <Text>{slotTime === null ? 'Se necessário, sem horário previsto' : `Horário previsto: ${describeDay(day)}, às ${slotTime}`}</Text>
      </Card>
      <Card>
        {/* "Se necessário" não tem o que pular. */}
        {slotTime === null ? null : (
          <OptionGroup label="Situação" role="radiogroup">
            <Option role="radio" label="Tomada" isSelected={draft.status === 'taken'} onPress={() => change({ status: 'taken' })} />
            <Option role="radio" label="Pulada" isSelected={draft.status === 'skipped'} onPress={() => change({ status: 'skipped' })} />
          </OptionGroup>
        )}
        {draft.status === 'taken' ? (
          <>
            <DateTimeField label="Dia em que tomou" mode="date" value={draft.day} error={errors.day} onChange={(value) => change({ day: value })} />
            <DateTimeField label="Hora em que tomou" mode="time" value={draft.time} error={errors.time} onChange={(time) => change({ time })} />
          </>
        ) : null}
        <Field
          label="Observação (opcional)"
          value={draft.note}
          error={errors.note}
          multiline
          autoComplete="off"
          onChangeText={(note) => change({ note })}
        />
      </Card>
      {message === null ? null : <Feedback tone="notice" message={message} />}
      <Button label="Salvar" size="lg" loading={isSaving} onPress={() => void handleSave()} />
      <Button label="Cancelar" variant="ghost" disabled={isSaving} onPress={onDone} />
      <Button label="Apagar registro" variant="ghost" disabled={isSaving} onPress={() => setIsAsking(true)} />
      <ConfirmDialog
        visible={isAsking}
        title="Apagar este registro?"
        message={
          slotTime === null
            ? `O registro de ${medicationName} será apagado.`
            : `O registro de ${medicationName} será apagado, e a dose de ${describeDay(day)}, às ${slotTime}, volta a ficar sem registro.`
        }
        confirmLabel="Apagar registro"
        isDestructive
        isBusy={isSaving}
        onCancel={() => setIsAsking(false)}
        onConfirm={() => void handleErase()}
      />
    </>
  );
}
