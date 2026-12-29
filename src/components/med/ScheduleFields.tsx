import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Feedback } from '@/components/ui/Feedback';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import { Text } from '@/components/ui/Text';
import { type DraftErrors, draftIntervalTimes, type MedicationDraft } from '@/features/medications/medication-draft';
import { INTERVAL_HOURS, MAX_TIMES_PER_MEDICATION } from '@/features/medications/schedule.schema';
import { WEEKDAYS } from '@/lib/calendar';
import { listOf } from '@/lib/list-of';

export interface ScheduleFieldsProps {
  draft: MedicationDraft;
  errors: DraftErrors;
  /** Hoje, `AAAA-MM-DD`. */
  today: string;
  /** `false` na agenda já em uso: o começo dela não muda mais. */
  hasStart?: boolean;
  onChange: (changes: Partial<MedicationDraft>) => void;
}

const USES = [
  { value: 'fixed', label: 'Em horários fixos' },
  { value: 'interval', label: 'A cada tantas horas' },
  { value: 'asNeeded', label: 'Se necessário' },
] as const;

/** Quando a pessoa toma o remédio: horários, dias e período. */
export function ScheduleFields({ draft, errors, today, hasStart = true, onChange }: ScheduleFieldsProps) {
  return (
    <>
      <Card>
        <OptionGroup label="Quando você toma" role="radiogroup" error={errors.use}>
          {USES.map(({ value, label }) => (
            <Option key={value} role="radio" label={label} isSelected={draft.use === value} onPress={() => onChange({ use: value })} />
          ))}
        </OptionGroup>
        {draft.use === 'fixed' ? <FixedFields draft={draft} errors={errors} onChange={onChange} /> : null}
        {draft.use === 'interval' ? <IntervalFields draft={draft} errors={errors} onChange={onChange} /> : null}
        {draft.use === 'asNeeded' ? <Text>Sem horário e sem lembrete. Você registra quando tomar.</Text> : null}
      </Card>
      <Card>
        {hasStart ? <StartFields draft={draft} errors={errors} today={today} onChange={onChange} /> : null}
        <OptionGroup label="Termina" role="radiogroup">
          <Option role="radio" label="Sem data para terminar" isSelected={!draft.hasEnd} onPress={() => onChange({ hasEnd: false })} />
          <Option role="radio" label="Tem um último dia" isSelected={draft.hasEnd} onPress={() => onChange({ hasEnd: true })} />
        </OptionGroup>
        {draft.hasEnd ? (
          <DateTimeField
            label="Último dia"
            mode="date"
            value={draft.endDay}
            minimumDay={(draft.startsToday ? null : draft.startDay) ?? today}
            error={errors.endDay}
            onChange={(endDay) => onChange({ endDay })}
          />
        ) : null}
      </Card>
    </>
  );
}

type PartProps = Omit<ScheduleFieldsProps, 'today' | 'hasStart'>;

function StartFields({ draft, errors, today, onChange }: Omit<ScheduleFieldsProps, 'hasStart'>) {
  return (
    <>
      <OptionGroup label="Começa" role="radiogroup">
        <Option role="radio" label="Hoje" isSelected={draft.startsToday} onPress={() => onChange({ startsToday: true })} />
        <Option role="radio" label="Em outro dia" isSelected={!draft.startsToday} onPress={() => onChange({ startsToday: false })} />
      </OptionGroup>
      {draft.startsToday ? (
        draft.use === 'asNeeded' ? null : <Text variant="caption">Hoje, só valem os horários que ainda não passaram.</Text>
      ) : (
        <DateTimeField
          label="Primeiro dia"
          mode="date"
          value={draft.startDay}
          minimumDay={today}
          error={errors.startDay}
          onChange={(startDay) => onChange({ startDay })}
        />
      )}
    </>
  );
}

function FixedFields({ draft, errors, onChange }: PartProps) {
  const { times, isEveryDay, weekdays } = draft;
  const nextId = Math.max(-1, ...times.map(({ id }) => id)) + 1;

  return (
    <>
      <View className="gap-3">
        {times.map(({ id, value }, index) => (
          <View key={id} className="gap-1">
            <DateTimeField
              label={`Horário ${index + 1}`}
              mode="time"
              value={value}
              onChange={(chosen) => onChange({ times: times.map((time) => (time.id === id ? { id, value: chosen } : time)) })}
            />
            {times.length > 1 ? (
              <Button
                label="Remover"
                accessibilityLabel={`Remover horário ${index + 1}${value === null ? '' : `, ${value}`}`}
                variant="ghost"
                className="self-start"
                onPress={() => onChange({ times: times.filter((time) => time.id !== id) })}
              />
            ) : null}
          </View>
        ))}
        {errors.times === undefined ? null : <Feedback tone="notice" message={errors.times} />}
        {times.length < MAX_TIMES_PER_MEDICATION ? (
          <Button label="Adicionar horário" variant="secondary" onPress={() => onChange({ times: [...times, { id: nextId, value: null }] })} />
        ) : (
          <Text variant="caption">{`Cada remédio pode ter até ${MAX_TIMES_PER_MEDICATION} horários.`}</Text>
        )}
      </View>
      <OptionGroup label="Em que dias" role="radiogroup">
        <Option role="radio" label="Todos os dias" isSelected={isEveryDay} onPress={() => onChange({ isEveryDay: true })} />
        <Option role="radio" label="Só em alguns dias" isSelected={!isEveryDay} onPress={() => onChange({ isEveryDay: false })} />
      </OptionGroup>
      {isEveryDay ? null : (
        <OptionGroup label="Dias da semana" role="group" isInline error={errors.weekdays}>
          {WEEKDAYS.map(({ number, short, name }) => {
            const isSelected = weekdays.includes(number);
            return (
              <Option
                key={number}
                role="checkbox"
                label={short}
                accessibilityLabel={name}
                isSelected={isSelected}
                onPress={() => onChange({ weekdays: isSelected ? weekdays.filter((day) => day !== number) : [...weekdays, number] })}
              />
            );
          })}
        </OptionGroup>
      )}
    </>
  );
}

function IntervalFields({ draft, errors, onChange }: PartProps) {
  const times = draftIntervalTimes(draft);

  return (
    <>
      <OptionGroup label="Intervalo" role="radiogroup" isInline error={errors.intervalHours}>
        {INTERVAL_HOURS.map((hours) => (
          <Option
            key={hours}
            role="radio"
            label={`${hours} horas`}
            isSelected={draft.intervalHours === hours}
            onPress={() => onChange({ intervalHours: hours })}
          />
        ))}
      </OptionGroup>
      <DateTimeField
        label="Primeiro horário"
        mode="time"
        value={draft.firstTime}
        error={errors.firstTime}
        onChange={(firstTime) => onChange({ firstTime })}
      />
      {times === null ? null : <Text accessibilityLiveRegion="polite">{`Horários: ${listOf(times)}, todos os dias.`}</Text>}
    </>
  );
}
