import { useRouter } from 'expo-router';

import { ScheduleFields } from '@/components/med/ScheduleFields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Feedback } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import type { DraftField } from '@/features/medications/medication-draft';
import { useNewMedication } from '@/features/medications/useNewMedication';
import { listOf } from '@/lib/list-of';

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
};

export default function NewMedicationRoute() {
  const router = useRouter();
  const today = useLocalNow().slice(0, 10);
  const { draft, errors, isSaving, hasFailed, change, save } = useNewMedication();
  const toCorrect = (Object.keys(FIELD_NAMES) as DraftField[]).filter((field) => errors[field] !== undefined);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/medications'));

  async function handleSave() {
    if (await save()) leave();
  }

  return (
    <Screen>
      <Text variant="title">Novo remédio</Text>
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
        <Field
          label="Quantidade"
          value={draft.doseLabel}
          error={errors.doseLabel}
          autoCorrect={false}
          autoComplete="off"
          onChangeText={(doseLabel) => change({ doseLabel })}
        />
      </Card>
      <ScheduleFields draft={draft} errors={errors} today={today} onChange={change} />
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
      {toCorrect.length > 0 ? (
        <Feedback tone="notice" message={`Nada foi salvo. Falta conferir: ${listOf(toCorrect.map((field) => FIELD_NAMES[field]))}.`} />
      ) : null}
      {hasFailed ? <Feedback tone="notice" message="Não foi possível salvar o remédio. Tente de novo." /> : null}
      <Button label="Salvar" size="lg" loading={isSaving} onPress={() => void handleSave()} />
      <Button label="Cancelar" variant="ghost" disabled={isSaving} onPress={leave} />
    </Screen>
  );
}
