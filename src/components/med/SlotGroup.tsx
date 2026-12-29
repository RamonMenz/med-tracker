import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useLocalNow } from '@/features/clock/useLocalNow';
import type { DaySlot } from '@/features/doses/day-doses';
import { useOpenCorrection } from '@/features/doses/useOpenCorrection';
import { type RecordableDose, useRecordDoses } from '@/features/doses/useRecordDoses';

import { DoseRow } from './DoseRow';
import { TakenAtDialog } from './TakenAtDialog';

/** Uma por linha: há nomes e quantidades com vírgula. */
const describeDoses = (doses: RecordableDose[]) =>
  doses.map(({ medicationName, expected }) => `${medicationName}, ${expected.doseLabel}`).join('\n');

/** As doses de um horário e o registro delas. */
export function SlotGroup({ slotTime, doses }: DaySlot) {
  const time = useLocalNow().slice(11);
  const correct = useOpenCorrection();
  const { asking, message, take, skip, canUndo, undo, answer, cancel } = useRecordDoses();
  const recordable = doses.flatMap(({ recordable: expected, medicationName }) => (expected === null ? [] : { expected, medicationName }));
  const onlyThis = (id: string) => recordable.filter(({ expected }) => expected.id === id);
  const asked = asking?.doses[0]?.expected;

  return (
    <Card>
      <Text variant="section">{slotTime}</Text>
      {doses.map((dose, index) => (
        <View key={dose.id} className={index === 0 ? '' : 'border-t border-light-border pt-3 dark:border-dark-border'}>
          <DoseRow
            dose={dose}
            slotTime={slotTime}
            onTake={() => take(onlyThis(dose.id))}
            onSkip={() => skip(onlyThis(dose.id))}
            onUndo={canUndo(dose.id) ? () => undo(dose.id) : null}
            onCorrect={() => correct(dose.id)}
          />
        </View>
      ))}
      {recordable.length > 1 ? (
        <Button label="Tomei todos" accessibilityLabel={`Tomei todos, ${slotTime}`} onPress={() => take(recordable)} />
      ) : null}
      {message === null ? null : <Feedback tone="notice" message={message} />}
      {asking?.timing === 'late' && asked ? (
        <TakenAtDialog dose={asked} description={describeDoses(asking.doses)} onAnswer={answer} onCancel={cancel} />
      ) : null}
      {asking?.timing === 'early' ? (
        <ConfirmDialog
          visible
          title="Registrar antes do horário?"
          message={`${describeDoses(asking.doses)}\n\nO horário previsto é ${slotTime}. O registro fica com a hora atual, ${time}.`}
          confirmLabel="Registrar"
          onCancel={cancel}
          onConfirm={() => answer(null)}
        />
      ) : null}
    </Card>
  );
}
