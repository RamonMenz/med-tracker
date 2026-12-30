import { type DoseOutcome, recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { daysOfPart, type HistoryPart, newestPart, onlyMedication, partBefore, type ShownDays, withRecent } from '@/features/doses/history-days';
import type { MedicationsList } from '@/features/medications/medications.repo';
import type { Dose, ExpectedDose, Schedule } from '@/types/models';

import { stopped, version } from '../../../test-utils/schedules';

const ZONE = 'America/Sao_Paulo';
const STAMP = new Date(0);
const SKIPPED: DoseOutcome = { status: 'skipped', note: null };
const A = version({ medicationId: 'A', times: ['08:00', '20:00'], effectiveFrom: '2026-10-01T00:00' });

const medications = (schedules: Schedule[], isConfirmed = true): MedicationsList => ({
  medications: [{ id: 'A', name: 'Zinco', note: null, status: 'active', createdAt: STAMP, updatedAt: STAMP, isPending: false }],
  schedules: schedules.map((item) => ({ ...item, isPending: false })), isConfirmed, unreadableCount: 0, isPartial: false,
});
const listed = (dose: Omit<Dose, 'createdAt' | 'updatedAt'>) => ({ ...dose, createdAt: STAMP, updatedAt: STAMP, isPending: false });
const record = (day: string, index = 0) => listed(recordOf(expectedDoses([A], day, ZONE)[index] as ExpectedDose, 'Zinco', ZONE, SKIPPED));
const asNeeded = (id: string, moment: string) =>
  listed({ ...record('2026-10-01'), id, day: moment.slice(0, 10), slotTime: null, scheduledFor: null, status: 'taken', takenAt: new Date(`${moment}:00-03:00`) });

const show = (part: HistoryPart, items: ReturnType<typeof listed>[], schedules = [A], now = '2026-12-28T10:00', change = {}) =>
  daysOfPart({ part, list: { items, isConfirmed: true, unreadableCount: 0, isPartial: false, ...change }, hasFailed: false, medications: medications(schedules), now, timeZone: ZONE });
const lines = (days: ReturnType<typeof show>) =>
  days.map(({ day, slots, asNeeded: others }) => [
    day, ...slots.flatMap(({ slotTime, doses }) => doses.map(({ description }) => `${slotTime} ${description}`)), ...others.map(({ description }) => description),
  ]);

describe('partes', () => {
  it('30 dias por vez, sem buraco nem repetição, até a primeira agenda; antes dela, tudo de uma vez', () => {
    const parts: HistoryPart[] = [newestPart('2026-12-28')];
    for (let next = partBefore(parts[0] as HistoryPart, medications([A])); next !== null; next = partBefore(next, medications([A]))) parts.push(next);
    expect(parts).toEqual([
      { from: '2026-11-29', to: null }, { from: '2026-10-30', to: '2026-11-28' }, { from: '2026-09-30', to: '2026-10-29' }, { from: null, to: '2026-09-29' },
    ]);
  });

  it('a primeira agenda no último dia da parte ainda conta para a seguinte', () => {
    const starts = (effectiveFrom: string) => medications([version({ medicationId: 'A', effectiveFrom })]);
    expect(partBefore({ from: '2026-11-29', to: null }, starts('2026-11-28T00:00'))).toEqual({ from: '2026-10-30', to: '2026-11-28' });
    expect(partBefore({ from: '2026-11-29', to: null }, starts('2026-11-29T00:00'))).toEqual({ from: null, to: '2026-11-28' });
  });

  it('sem a confirmação dos remédios, não pede o histórico inteiro de uma vez', () => {
    expect(partBefore({ from: '2026-09-30', to: null }, medications([A], false))).toBeNull();
    expect(partBefore({ from: '2026-11-29', to: null }, medications([A], false))).not.toBeNull();
    expect(partBefore({ from: '2026-11-29', to: null }, medications([]))).toEqual({ from: null, to: '2026-11-28' });
  });
});

it('com um remédio só, as partes vão até o começo da agenda dele, e as doses são só as dele', () => {
  const both = medications([A, version({ medicationId: 'B', times: ['12:00'], effectiveFrom: '2026-12-27T00:00' })]);
  both.medications.push({ ...both.medications[0], id: 'B', name: 'Água' } as (typeof both.medications)[number]);
  const only = onlyMedication(both, 'B');
  expect(partBefore({ from: '2026-11-29', to: null }, only)).toEqual({ from: null, to: '2026-11-28' });
  const days = daysOfPart({ part: newestPart('2026-12-28'), list: { items: [], isConfirmed: true, unreadableCount: 0, isPartial: false }, hasFailed: false, medications: only, now: '2026-12-28T10:00', timeZone: ZONE });
  expect(days.map(({ day, slots }) => [day, ...slots.flatMap(({ doses }) => doses.map(({ medicationName }) => medicationName))])).toEqual([['2026-12-27', 'Água']]);
});

describe('dias', () => {
  it('do mais novo para o mais antigo; hoje, sem o que ainda não chegou', () => {
    const start = version({ medicationId: 'A', times: ['08:00', '20:00'], effectiveFrom: '2026-12-26T12:00' });
    expect(lines(show(newestPart('2026-12-28'), [record('2026-12-27', 1)], [start]))).toEqual([
      ['2026-12-28', '08:00 Sem registro'],
      ['2026-12-27', '08:00 Sem registro', '20:00 Pulada'],
      ['2026-12-26', '20:00 Sem registro'],
    ]);
  });

  it('dose de hoje registrada antes da hora aparece', () => {
    const today = version({ medicationId: 'A', times: ['08:00', '20:00'], effectiveFrom: '2026-12-28T12:00' });
    expect(lines(show(newestPart('2026-12-28'), [record('2026-12-28', 1)], [today]))).toEqual([['2026-12-28', '20:00 Pulada']]);
  });

  it('dias com o uso encerrado não aparecem como sem registro (RF-17)', () => {
    const schedules = [A, stopped('2026-12-20T00:00'), version({ medicationId: 'A', times: ['08:00'], effectiveFrom: '2026-12-27T00:00' })];
    expect(show(newestPart('2026-12-28'), [], schedules).map(({ day }) => day).slice(0, 4)).toEqual(['2026-12-28', '2026-12-27', '2026-12-19', '2026-12-18']);
  });

  it('cada parte mostra só os dias dela', () => {
    const days = show({ from: '2026-09-30', to: '2026-10-29' }, []).map(({ day }) => day);
    expect([days[0], days.at(-1), days.length]).toEqual(['2026-10-29', '2026-10-01', 29]);
  });

  it('"se necessário" aparece no dia, na ordem da hora, também antes da primeira agenda', () => {
    const items = [asNeeded('a', '2026-09-20T15:00'), asNeeded('b', '2026-09-20T09:30'), asNeeded('c', '2026-09-19T22:00')];
    expect(lines(show({ from: null, to: '2026-09-29' }, items))).toEqual([
      ['2026-09-20', 'Tomada às 09:30', 'Tomada às 15:00'], ['2026-09-19', 'Tomada às 22:00'],
    ]);
  });

  it('remédio sendo apagado: os registros dele já não aparecem', () => {
    expect(show({ from: null, to: '2026-09-29' }, [{ ...asNeeded('a', '2026-09-20T15:00'), medicationId: 'apagado' }])).toEqual([]);
  });

  it('se chega de outro aparelho uma agenda mais antiga, a última parte mostra os dias dela', () => {
    const older = version({ medicationId: 'A', times: ['08:00'], effectiveFrom: '2026-09-28T00:00' });
    expect(show({ from: null, to: '2026-09-29' }, [], [older]).map(({ day }) => day)).toEqual(['2026-09-29', '2026-09-28']);
  });

  it('sem a resposta do servidor ou com registro ilegível, não afirma que falta registro (SEG-08)', () => {
    const last = (change: object) => lines(show(newestPart('2026-12-28'), [], [A], undefined, change))[1];
    expect(last({ isConfirmed: false })).toEqual(['2026-12-27', '08:00 Sem registro neste aparelho', '20:00 Sem registro neste aparelho']);
    expect(last({ unreadableCount: 1 })).toEqual(['2026-12-27', '08:00 Situação desconhecida', '20:00 Situação desconhecida']);
  });
});

describe('dias que não mudaram são os mesmos objetos', () => {
  const all = medications([A]);
  const before = [record('2026-12-26'), record('2026-12-27')];
  const shownDays: ShownDays = new Map();
  const again = (items: ReturnType<typeof listed>[], change: { now?: string; medications?: MedicationsList; isConfirmed?: boolean } = {}) => {
    const input = { part: newestPart('2026-12-28'), list: { items, isConfirmed: change.isConfirmed ?? true, unreadableCount: 0, isPartial: false }, hasFailed: false, medications: change.medications ?? all, now: change.now ?? '2026-12-28T10:00', timeZone: ZONE };
    const days = daysOfPart(input, shownDays);
    // O reaproveitado é igual ao que seria refeito.
    expect(days).toEqual(daysOfPart(input));
    return days;
  };
  /** Os dias refeitos entre uma vez e outra. */
  const redone = (first: ReturnType<typeof again>, second: ReturnType<typeof again>) => second.filter((day) => !first.includes(day)).map(({ day }) => day);

  it('um registro novo, corrigido ou apagado refaz só o dia dele', () => {
    const first = again(before);
    const added = again([...before, record('2026-12-28')]);
    expect(redone(first, added)).toEqual(['2026-12-28']);
    const corrected = again([{ ...record('2026-12-26'), note: 'enjoo' }, ...before.slice(1)]);
    expect(redone(added, corrected)).toEqual(['2026-12-28', '2026-12-26']);
    expect(redone(corrected, again(before.slice(1)))).toEqual(['2026-12-26']);
  });

  it('o minuto que passa refaz só hoje; o remédio, a conexão e a virada do dia, todos', () => {
    const first = again(before);
    expect(redone(first, again(before, { now: '2026-12-28T10:01' }))).toEqual(['2026-12-28']);
    const total = first.length;
    expect(redone(again(before), again(before, { medications: medications([A]) }))).toHaveLength(total);
    expect(redone(again(before), again(before, { isConfirmed: false }))).toHaveLength(total);
    expect(redone(again(before), again(before, { now: '2026-12-29T00:00' }))).toHaveLength(total);
  });
});

it('sem o servidor, os últimos dias vêm da cópia do aparelho; confirmada, a parte vale sozinha', () => {
  const list = (isConfirmed: boolean, ...items: ReturnType<typeof listed>[]) => ({ items, isConfirmed, unreadableCount: 0, isPartial: false });
  const [kept, changed, copied] = [record('2026-12-27'), { ...record('2026-12-26'), note: 'daqui' }, record('2026-12-26')];
  expect(withRecent(list(false, changed), list(false, kept, copied))).toEqual(list(false, changed, kept));
  expect(withRecent(list(true), list(true, kept))).toEqual(list(true));
  expect(withRecent(list(false, kept), null)).toEqual(list(false, kept));
});
