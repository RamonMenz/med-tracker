import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import { useChangeMedication } from '@/features/medications/useChangeMedication';
import type { Medication, Schedule } from '@/types/models';

import { DeleteMedicationButton } from './DeleteMedicationButton';
import { MedicationForm } from './MedicationForm';

export interface ChangeMedicationFormProps {
  medication: Medication;
  /** Todas as agendas da conta. */
  schedules: Schedule[];
  onDone: () => void;
}

/** Use com `key={medication.id}`: o formulário é de um remédio só (ver `useChangeMedication`). */
export function ChangeMedicationForm({ medication, schedules, onDone }: ChangeMedicationFormProps) {
  const today = useLocalNow().slice(0, 10);
  const { form, stage, isResuming, resume, startChoices, save, stop } = useChangeMedication(medication, schedules);
  const [isStopping, setIsStopping] = useState(false);
  const isActive = stage === 'inUse' || stage === 'upcoming';

  async function handleSave() {
    if (await save()) onDone();
  }

  async function handleStop() {
    const isStopped = await stop();
    setIsStopping(false);
    if (isStopped) onDone();
  }

  return (
    <>
      {stage === 'inUse' ? <Text>O que você mudar vale daqui para a frente. Os dias que já passaram continuam como estavam.</Text> : null}
      {stage === 'unknown' ? <Text>Não foi possível ler a agenda deste remédio. Aqui dá para corrigir o nome e a observação.</Text> : null}
      {stage === 'ended' && !isResuming ? (
        <Card>
          <Text>O uso deste remédio está encerrado.</Text>
          <Button label="Retomar uso" variant="secondary" onPress={resume} />
        </Card>
      ) : null}
      <MedicationForm
        form={form}
        today={today}
        schedule={isActive || isResuming ? { hasStart: stage !== 'inUse' } : null}
        onSave={() => void handleSave()}
        onCancel={onDone}
      >
        {startChoices === null ? null : (
          <Card>
            <OptionGroup label="Quando a mudança começa" role="radiogroup" error={form.errors.changeStart}>
              <Option
                role="radio"
                label="A partir de agora"
                detail={startChoices.now}
                isSelected={form.draft.changeStart === 'now'}
                onPress={() => form.change({ changeStart: 'now' })}
              />
              <Option
                role="radio"
                label="A partir de amanhã"
                detail={startChoices.tomorrow}
                isSelected={form.draft.changeStart === 'tomorrow'}
                onPress={() => form.change({ changeStart: 'tomorrow' })}
              />
            </OptionGroup>
          </Card>
        )}
      </MedicationForm>
      {isActive ? <Button label="Encerrar uso" variant="secondary" disabled={form.isSaving} onPress={() => setIsStopping(true)} /> : null}
      <DeleteMedicationButton
        medication={medication}
        disabled={form.isSaving}
        onStop={isActive ? () => setIsStopping(true) : null}
        onDeleted={onDone}
      />
      <ConfirmDialog
        visible={isStopping}
        title={`Encerrar o uso de ${medication.name}?`}
        message="A partir de agora, este remédio não terá mais doses previstas nem lembretes. O histórico continua guardado, e você pode retomar o uso quando quiser. O que você mudou nesta tela não será salvo."
        confirmLabel="Encerrar uso"
        isBusy={form.isSaving}
        onCancel={() => setIsStopping(false)}
        onConfirm={() => void handleStop()}
      />
    </>
  );
}
