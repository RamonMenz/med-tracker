import { stopVersion } from '@/domain/schedule-change';
import { describeNextDoses, openMedication, readChanges } from '@/features/medications/medication-changes';
import type { MedicationDraft } from '@/features/medications/medication-draft';
import type { Medication, Schedule } from '@/types/models';

import { stopped, version } from '../../../test-utils/schedules';

const NOW = '2026-12-28T10:00';
const MEDICATION: Medication = { id: 'A', name: 'Remédio A', note: null, status: 'active', createdAt: new Date(0), updatedAt: new Date(0) };
const NONE = new Set<string>();

/** Abre, muda e lê, como a tela faz. */
function change(versions: Schedule[], changes: Partial<MedicationDraft>, { isResuming = false, others = [] as Schedule[], now = NOW } = {}) {
  const opened = openMedication(MEDICATION, versions, NOW);
  return readChanges({ opened, draft: { ...opened.draft, ...changes }, isResuming, now, schedules: [...versions, ...others], recordedDoseIds: NONE });
}
const times = (...values: string[]) => values.map((value, id) => ({ id, value }));

describe('abrir', () => {
  it.each<[string, Partial<Schedule>, Partial<MedicationDraft>]>([
    ['horários fixos', { times: ['08:00', '20:00'], weekdays: [2, 4], endDate: '2027-01-10' }, { use: 'fixed', times: times('08:00', '20:00'), isEveryDay: false, weekdays: [2, 4], hasEnd: true, endDay: '2027-01-10', startsToday: true }],
    ['a cada 8 horas', { kind: 'interval', times: ['06:00', '14:00', '22:00'], intervalHours: 8 }, { use: 'interval', intervalHours: 8, firstTime: '06:00', hasEnd: false }],
    ['se necessário', { kind: 'asNeeded', times: [] }, { use: 'asNeeded' }],
    ['ainda por começar', { effectiveFrom: '2027-01-05T00:00' }, { startsToday: false, startDay: '2027-01-05' }],
  ])('%s: mostra o que está valendo, e salvar sem mexer não grava nada', (_name, schedule, draft) => {
    const versions = [version(schedule)];
    expect(openMedication(MEDICATION, versions, NOW).draft).toMatchObject({ name: 'Remédio A', note: '', doseLabel: '1 comprimido', ...draft });
    expect(change(versions, {})).toEqual({ errors: null, changes: {} });
  });

  it('com uma mudança marcada para amanhã, mostra ela, e corrigir o nome não a cancela', () => {
    const versions = [version(), version({ times: ['20:00'], effectiveFrom: '2026-12-29T00:00' })];
    expect(openMedication(MEDICATION, versions, NOW).draft.times).toEqual(times('20:00'));
    expect(change(versions, { name: 'Novo' })).toEqual({ errors: null, changes: { text: { name: 'Novo', note: null } } });
  });
});

describe('em uso', () => {
  it('grava só o que mudou, a partir de agora', () => {
    expect(change([version()], { times: times('09:00'), doseLabel: '2 comprimidos ' })).toEqual({
      errors: null,
      changes: {
        schedules: [{ medicationId: 'A', kind: 'fixed', doseLabel: '2 comprimidos', times: ['09:00'], weekdays: null, intervalHours: null, effectiveFrom: NOW, endDate: null }],
      },
    });
  });

  it('com mais uma dose hoje, exige a escolha', () => {
    const later = { times: times('20:00') };
    expect(change([version()], later).errors).toEqual({ changeStart: 'Esta mudança cria mais uma dose hoje. Escolha quando ela começa a valer.' });
    expect(change([version()], { ...later, changeStart: 'now' })).toMatchObject({ changes: { schedules: [{ effectiveFrom: NOW }] } });
    expect(change([version()], { ...later, changeStart: 'tomorrow' })).toMatchObject({ changes: { schedules: [{ effectiveFrom: '2026-12-29T00:00' }] } });

    const opened = openMedication(MEDICATION, [version()], NOW);
    const describeStart = (start: 'now' | 'tomorrow') => describeNextDoses(opened, { ...opened.draft, ...later }, start, NOW, [version()]);
    expect([describeStart('now'), describeStart('tomorrow')]).toEqual(['Hoje ainda: 20:00', 'Nada mais hoje. Em 29/12/2026: 20:00']);
  });

  it('no último dia do tratamento, com a dose já passada, ainda dá para corrigir o nome', () => {
    const lastDay = [version({ endDate: '2026-12-28' })];
    expect(change(lastDay, { name: 'Novo' })).toEqual({ errors: null, changes: { text: { name: 'Novo', note: null } } });
    expect(change(lastDay, { times: times('09:00') }).errors).toHaveProperty('endDay');
  });

  it('fim antes de hoje indica como parar agora', () => {
    expect(change([version()], { hasEnd: true, endDay: '2026-12-27' }).errors).toEqual({
      endDay: 'O último dia não pode ser antes de hoje. Para parar agora, use "Encerrar uso".',
    });
  });

  it('o limite do dia conta os outros remédios, e não a agenda que está sendo trocada', () => {
    const hours = Array.from({ length: 12 }, (_, hour) => String(hour).padStart(2, '0'));
    const others = [version({ medicationId: 'B', times: hours.map((hour) => `${hour}:00`) }), version({ medicationId: 'C', times: hours.slice(1).map((hour) => `${hour}:15`) })];
    expect(change([version({ times: ['20:00'] })], { times: times('21:00') }, { others }).errors).toBeNull();
    expect(change([version({ times: ['20:00'] })], { times: times('20:00', '21:00') }, { others }).errors).toHaveProperty('times');
  });
});

describe('por começar', () => {
  const upcoming = () => [version({ effectiveFrom: '2027-01-05T00:00' })];

  it('adiar cancela o começo anterior', () => {
    expect(change(upcoming(), { startDay: '2027-01-10' })).toMatchObject({
      changes: { schedules: [{ kind: 'stopped', effectiveFrom: NOW }, { kind: 'fixed', effectiveFrom: '2027-01-10T00:00' }] },
    });
  });

  it('começar hoje vale de agora', () => {
    expect(change(upcoming(), { startsToday: true })).toMatchObject({ changes: { schedules: [{ kind: 'fixed', effectiveFrom: NOW }] } });
  });
});

describe('encerrado', () => {
  const ended = () => [version({ times: ['08:00', '20:00'], endDate: '2026-12-20' })];

  it('sem retomar, só o nome e a observação mudam', () => {
    expect(change(ended(), { note: 'com água', times: times('10:00') })).toEqual({ errors: null, changes: { text: { name: 'Remédio A', note: 'com água' } } });
    expect(change(ended(), { name: ' ' }).errors).toEqual({ name: 'Informe o nome do remédio.' });
  });

  it('retomar abre com a agenda antiga, sem o fim que já passou, e grava mesmo sem mudar nada', () => {
    expect(openMedication(MEDICATION, ended(), NOW).draft).toMatchObject({ times: times('08:00', '20:00'), hasEnd: false, endDay: null, startsToday: true });
    expect(change(ended(), {}, { isResuming: true })).toMatchObject({ changes: { schedules: [{ kind: 'fixed', effectiveFrom: NOW, endDate: null }] } });
    expect(change(ended(), { startsToday: false, startDay: '2027-01-02' }, { isResuming: true })).toMatchObject({ changes: { schedules: [{ effectiveFrom: '2027-01-02T00:00' }] } });
  });

  it('retomar no mesmo minuto em que começou e encerrou também grava', () => {
    const versions = [version({ effectiveFrom: NOW }), stopped(NOW)];
    expect(change(versions, {}, { isResuming: true })).toMatchObject({ changes: { schedules: [{ kind: 'fixed', effectiveFrom: NOW }] } });
  });

  it('encerrado e retomado no mesmo dia, com a primeira dose já passada, também pergunta', () => {
    const versions = [version({ times: ['08:00'] }), stopped('2026-12-28T09:00')];
    expect(change(versions, { times: times('20:00') }, { isResuming: true }).errors).toHaveProperty('changeStart');
  });
});

it('sem agenda legível, só o nome e a observação mudam', () => {
  expect(openMedication(MEDICATION, [], NOW)).toMatchObject({ stage: 'unknown', schedule: null });
  expect(change([], { name: 'Novo' })).toEqual({ errors: null, changes: { text: { name: 'Novo', note: null } } });
});

it('encerrar guarda a quantidade e não deixa horário', () => {
  expect(stopVersion(version({ doseLabel: '5 ml' }), NOW)).toEqual({
    medicationId: 'A', kind: 'stopped', doseLabel: '5 ml', times: [], weekdays: null, intervalHours: null, effectiveFrom: NOW, endDate: null,
  });
});
