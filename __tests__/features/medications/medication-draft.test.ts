import { expectedDoses } from '@/domain/schedule';
import { type DraftErrors, EMPTY_DRAFT, type MedicationDraft, readDraft } from '@/features/medications/medication-draft';
import { describeSchedule } from '@/features/medications/schedule-text';

import { version } from '../../../test-utils/schedules';

/** Uma segunda-feira. */
const NOW = '2026-12-28T10:00';
const FILLED: MedicationDraft = { ...EMPTY_DRAFT, name: ' Remédio A ', doseLabel: ' 1 comprimido ', use: 'fixed', times: [{ id: 0, value: '20:00' }] };
const times = (...values: (string | null)[]) => values.map((value, id) => ({ id, value }));

const read = (change: Partial<MedicationDraft>, others = [version({ medicationId: 'B' })]) => readDraft({ ...FILLED, ...change }, NOW, others);
const errorsOf = (change: Partial<MedicationDraft>): DraftErrors | null => read(change).errors;
function scheduleOf(change: Partial<MedicationDraft>) {
  const result = read(change);
  if (result.errors !== null) throw new Error(JSON.stringify(result.errors));
  return result.schedule;
}

it('o formulário começa sem nome, quantidade nem horário, e diz só o que está na tela', () => {
  expect(readDraft(EMPTY_DRAFT, NOW, []).errors).toEqual({
    name: 'Informe o nome do remédio.',
    doseLabel: 'Informe a quantidade.',
    use: 'Escolha quando você toma.',
  });
});

it('guarda o texto sem espaços sobrando, e a observação vazia como ausente', () => {
  expect(read({ note: '  ' })).toEqual({
    errors: null,
    medication: { name: 'Remédio A', note: null, status: 'active' },
    schedule: {
      kind: 'fixed', doseLabel: '1 comprimido', times: ['20:00'], weekdays: null, intervalHours: null, effectiveFrom: NOW, endDate: null,
    },
  });
});

describe('recusas', () => {
  it.each<[string, Partial<MedicationDraft>, DraftErrors]>([
    ['só espaços', { name: '   ', doseLabel: ' ' }, { name: 'Informe o nome do remédio.', doseLabel: 'Informe a quantidade.' }],
    ['sem horário', { times: times(null) }, { times: 'Informe pelo menos um horário.' }],
    ['um horário vazio entre outros', { times: times('08:00', null) }, { times: 'Preencha ou remova o horário vazio.' }],
    ['dois horários iguais', { times: times('08:00', '08:00') }, { times: 'Há dois horários iguais.' }],
    ['nenhum dia', { isEveryDay: false }, { weekdays: 'Escolha pelo menos um dia.' }],
    ['intervalo vazio', { use: 'interval' }, { intervalHours: 'Escolha o intervalo.', firstTime: 'Informe o primeiro horário.' }],
    ['início sem dia', { startsToday: false }, { startDay: 'Informe o dia em que começa.' }],
    ['início ontem', { startsToday: false, startDay: '2026-12-27' }, { startDay: 'O início não pode ser antes de hoje. Se você já toma este remédio, escolha "Hoje".' }],
    ['fim sem dia', { hasEnd: true }, { endDay: 'Informe o último dia.' }],
    ['fim antes do início', { startsToday: false, startDay: '2027-01-05', hasEnd: true, endDay: '2027-01-04' }, { endDay: 'O último dia não pode ser antes do início.' }],
    ['período sem dose', { times: times('08:00'), hasEnd: true, endDay: '2026-12-28' }, { endDay: 'Nenhuma dose cabe nesse período. Confira os horários, os dias e o fim.' }],
  ])('%s', (_name, change, errors) => {
    expect(errorsOf(change)).toEqual(errors);
  });

  it('nome comprido demais indica o campo', () => {
    expect(Object.keys(errorsOf({ name: 'a'.repeat(81) }) ?? {})).toEqual(['name']);
    expect(errorsOf({ name: 'a'.repeat(80) })).toBeNull();
  });

  it('mais de 24 horários diferentes num dia, somando os outros remédios', () => {
    const hours = Array.from({ length: 12 }, (_, hour) => String(hour).padStart(2, '0'));
    const others = [version({ medicationId: 'B', times: hours.map((hour) => `${hour}:00`) }), version({ medicationId: 'C', times: hours.map((hour) => `${hour}:15`) })];
    const message = 'Com este remédio, um dia passaria de 24 horários diferentes, o máximo do app.';
    expect(read({}, others).errors).toEqual({ times: message });
    expect(read({ use: 'interval', intervalHours: 12, firstTime: '06:30' }, others).errors).toEqual({ firstTime: message });
    expect(read({ use: 'asNeeded' }, others).errors).toBeNull();
    expect(read({ times: times('01:00') }, others).errors).toBeNull();
  });
});

describe('o que é gravado', () => {
  it('horários em ordem e dias escolhidos', () => {
    expect(scheduleOf({ times: times('20:00', '08:00'), isEveryDay: false, weekdays: [6, 2, 4] })).toMatchObject({ times: ['08:00', '20:00'], weekdays: [2, 4, 6] });
  });

  it('os sete dias são "todos os dias"', () => {
    expect(scheduleOf({ isEveryDay: false, weekdays: [1, 2, 3, 4, 5, 6, 7] }).weekdays).toBeNull();
  });

  it('o que ficou preenchido em outra escolha não é gravado', () => {
    const leftovers = { times: times('20:00', null), isEveryDay: false, weekdays: [2], intervalHours: 8, firstTime: '06:00', endDay: '2027-01-01', startDay: '2020-01-01' };
    expect(scheduleOf({ ...leftovers, use: 'interval' })).toMatchObject({ times: ['06:00', '14:00', '22:00'], weekdays: null, intervalHours: 8, effectiveFrom: NOW, endDate: null });
    expect(scheduleOf({ ...leftovers, use: 'asNeeded' })).toMatchObject({ times: [], weekdays: null, intervalHours: null });
    expect(scheduleOf({ ...leftovers, times: times('20:00') })).toMatchObject({ times: ['20:00'], weekdays: [2], intervalHours: null });
  });

  it('hoje vale de agora; escolher a data de hoje dá no mesmo; outro dia vale desde a meia-noite', () => {
    expect(scheduleOf({}).effectiveFrom).toBe(NOW);
    expect(scheduleOf({ startsToday: false, startDay: '2026-12-28' }).effectiveFrom).toBe(NOW);
    expect(scheduleOf({ startsToday: false, startDay: '2027-01-02' }).effectiveFrom).toBe('2027-01-02T00:00');
  });

  /** O que a tela Hoje (T-501) vai mostrar. */
  const dosesOn = (change: Partial<MedicationDraft>, day: string) =>
    expectedDoses([version({ ...scheduleOf(change), medicationId: 'A' })], day, 'America/Sao_Paulo').map(({ slotTime }) => slotTime);

  it('RF-10, RF-13 e RF-14: as doses previstas são só as do período, e nenhuma em "se necessário"', () => {
    const treatment = { times: times('08:00', '20:00'), startsToday: false, startDay: '2027-01-02', hasEnd: true, endDay: '2027-01-03' };
    expect(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map((day) => dosesOn(treatment, day).length)).toEqual([0, 2, 2, 0]);
    // 08:00 de hoje já passou quando a pessoa cadastrou às 10:00.
    expect(dosesOn({ times: times('08:00', '20:00') }, '2026-12-28')).toEqual(['20:00']);
    expect(dosesOn({ use: 'asNeeded' }, '2026-12-28')).toEqual([]);
  });
});

it.each([
  [{}, 'Todos os dias: 20:00'],
  [{ isEveryDay: false, weekdays: [7, 1] }, 'Domingo e sábado: 20:00'],
  [{ use: 'interval' as const, intervalHours: 8, firstTime: '06:00' }, 'A cada 8 horas, todos os dias: 06:00, 14:00 e 22:00'],
  [{ use: 'asNeeded' as const }, 'Se necessário, sem horário e sem lembrete'],
])('a lista descreve a agenda: %j', (change, text) => {
  expect(describeSchedule(scheduleOf(change))).toBe(text);
});
