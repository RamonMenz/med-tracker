import { Button } from '@/components/ui/Button';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Dialog } from '@/components/ui/Dialog';
import { Feedback } from '@/components/ui/Feedback';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import { Text } from '@/components/ui/Text';
import type { PeriodKind } from '@/features/export/export-period';
import { useExportCsv } from '@/features/export/useExportCsv';

const PERIODS: { kind: PeriodKind; label: string }[] = [
  { kind: 'last7', label: 'Últimos 7 dias' },
  { kind: 'last30', label: 'Últimos 30 dias' },
  { kind: 'all', label: 'Tudo' },
  { kind: 'custom', label: 'Escolher os dias' },
];

/** O botão e o diálogo de exportar. Se faltar dado, o mesmo diálogo avisa antes de gerar o arquivo. */
export function ExportHistory() {
  const { open, cancel, exportPeriod, exportAnyway, isOpen, stage, warning, message, savedMessage, today, period, changePeriod, errors } = useExportCsv();

  return (
    <>
      <Button label="Exportar o histórico" variant="secondary" onPress={open} />
      {savedMessage === null ? null : <Feedback tone="success" message={savedMessage} />}
      <Dialog visible={isOpen} title={warning === null ? 'Exportar o histórico' : 'O arquivo pode ficar incompleto'} onRequestClose={cancel}>
        {warning === null ? (
          <>
            <OptionGroup label="Período" role="radiogroup">
              {PERIODS.map(({ kind, label }) => (
                <Option key={kind} role="radio" label={label} isSelected={period.kind === kind} onPress={() => changePeriod({ kind })} />
              ))}
            </OptionGroup>
            {period.kind === 'custom' ? (
              <>
                <DateTimeField
                  label="Primeiro dia" mode="date" maximumDay={today} value={period.firstDay} error={errors.firstDay}
                  onChange={(firstDay) => changePeriod({ firstDay })}
                />
                <DateTimeField
                  label="Último dia" mode="date" maximumDay={today} value={period.lastDay} error={errors.lastDay}
                  onChange={(lastDay) => changePeriod({ lastDay })}
                />
              </>
            ) : null}
            {message === null ? null : <Feedback tone="notice" message={message} />}
            <Button label="Exportar" loading={stage !== 'choosing'} onPress={exportPeriod} />
            <Button label="Cancelar" variant="ghost" disabled={stage === 'saving'} onPress={cancel} />
          </>
        ) : (
          <>
            <Text accessibilityRole="alert">{warning}</Text>
            <Button label="Cancelar" variant="secondary" disabled={stage === 'saving'} onPress={cancel} />
            <Button label="Exportar mesmo assim" loading={stage === 'saving'} onPress={exportAnyway} />
          </>
        )}
      </Dialog>
    </>
  );
}
