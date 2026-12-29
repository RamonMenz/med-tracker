import type { ReactNode } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Text } from '@/components/ui/Text';
import type { DraftField } from '@/features/medications/medication-draft';
import type { DraftForm } from '@/features/medications/useMedicationDraft';
import { listOf } from '@/lib/list-of';

import { ScheduleFields } from './ScheduleFields';

/** Na ordem da tela. */
const FIELD_NAMES: Record<DraftField, string> = {
  name: 'nome',
  doseLabel: 'quantidade',
  use: 'quando você toma',
  times: 'horários',
  weekdays: 'dias da semana',
  intervalHours: 'intervalo',
  firstTime: 'primeiro horário',
  startDay: 'primeiro dia',
  endDay: 'último dia',
  note: 'observação',
  changeStart: 'quando a mudança começa',
};

export interface MedicationFormProps {
  form: DraftForm;
  /** Hoje, `AAAA-MM-DD`. */
  today: string;
  /** `null` esconde a quantidade e a agenda. */
  schedule: { hasStart: boolean } | null;
  /** Logo acima de Salvar. */
  children?: ReactNode;
  onSave: () => void;
  onCancel: () => void;
}

/** Campos do remédio, no cadastro e na mudança. */
export function MedicationForm({ form, today, schedule, children, onSave, onCancel }: MedicationFormProps) {
  const { draft, errors, isSaving, hasFailed, change } = form;
  const toCorrect = (Object.keys(FIELD_NAMES) as DraftField[]).filter((field) => errors[field] !== undefined);

  return (
    <>
      <Card>
        <Text>Escreva como está na sua receita.</Text>
        {/* Sem completar nem corrigir: o nome é o que a pessoa escreveu (SEG-01). */}
        <Field
          label="Nome do remédio"
          value={draft.name}
          error={errors.name}
          autoCorrect={false}
          autoComplete="off"
          onChangeText={(name) => change({ name })}
        />
        {schedule === null ? null : (
          <Field
            label="Quantidade"
            value={draft.doseLabel}
            error={errors.doseLabel}
            autoCorrect={false}
            autoComplete="off"
            onChangeText={(doseLabel) => change({ doseLabel })}
          />
        )}
      </Card>
      {schedule === null ? null : (
        <ScheduleFields draft={draft} errors={errors} today={today} hasStart={schedule.hasStart} onChange={change} />
      )}
      <Card>
        <Field
          label="Observação (opcional)"
          value={draft.note}
          error={errors.note}
          multiline
          autoComplete="off"
          onChangeText={(note) => change({ note })}
        />
      </Card>
      {children}
      {toCorrect.length > 0 ? (
        <Feedback tone="notice" message={`Nada foi salvo. Falta conferir: ${listOf(toCorrect.map((field) => FIELD_NAMES[field]))}.`} />
      ) : null}
      {hasFailed ? <Feedback tone="notice" message="Não foi possível salvar. Tente de novo." /> : null}
      <Button label="Salvar" size="lg" loading={isSaving} onPress={onSave} />
      <Button label="Cancelar" variant="ghost" disabled={isSaving} onPress={onCancel} />
    </>
  );
}
