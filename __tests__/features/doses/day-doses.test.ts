import { asNeededRecordOf, type DoseOutcome, recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { countUnrecorded, dayDoses, knowledgeOf, type RecordsKnowledge } from '@/features/doses/day-doses';
import type { Dose, ExpectedDose, Schedule } from '@/types/models';

import { stopped, version } from '../../../test-utils/schedules';

const ZONE = 'America/Sao_Paulo';
const DAY = '2026-12-28';
const STAMP = new Date(0);
const medication = (id: string, name: string) => ({ id, name, note: null, status: 'active' as const, createdAt: STAMP, updatedAt: STAMP, isPending: false });
const MEDICATIONS = [medication('A', 'Zinco'), medication('B', 'Água')];
const taken = (moment: string): DoseOutcome => ({ status: 'taken', takenAt: new Date(`${moment}:00-03:00`), note: null });

function record(schedule: Schedule, outcome: DoseOutcome, change: Partial<Dose & { isPending: boolean }> = {}, day = DAY) {
  const [expected] = expectedDoses([schedule], day, ZONE) as [ExpectedDose];
  return { ...recordOf(expected, 'Nome antigo', ZONE, outcome), createdAt: STAMP, updatedAt: STAMP, isPending: false, ...change };
}

function show(schedules: Schedule[], records: ReturnType<typeof record>[] | null, change: { knowledge?: RecordsKnowledge; now?: string; day?: string; medications?: typeof MEDICATIONS } = {}) {
  const { knowledge = 'complete', now = `${DAY}T10:00`, day = DAY, medications = MEDICATIONS } = change;
  const list = { medications, schedules: schedules.map((item) => ({ ...item, isPending: false })), isConfirmed: true, unreadableCount: 0, isPartial: false };
  return dayDoses({ medications: list, records, knowledge, day, now, timeZone: ZONE });
}
const lines = (slots: ReturnType<typeof show>) =>
  slots.map(({ slotTime, doses }) => [slotTime, ...doses.map((dose) => `${dose.medicationName}, ${dose.doseLabel}: ${dose.description}`)]);

const EIGHT = version({ medicationId: 'A', times: ['08:00', '20:00'] });

test('agrupa por horário, em ordem, com nome, quantidade e situação de cada dose', () => {
  const schedules = [EIGHT, version({ medicationId: 'B', times: ['08:00', '09:00'], doseLabel: '5 ml' })];
  expect(lines(show(schedules, [record(EIGHT, taken(`${DAY}T08:10`), { isPending: true })]))).toEqual([
    ['08:00', 'Água, 5 ml: Sem registro', 'Nome antigo, 1 comprimido: Tomada às 08:10'],
    ['09:00', 'Água, 5 ml: Sem registro'],
    ['20:00', 'Zinco, 1 comprimido: Prevista'],
  ]);
  expect(show([EIGHT], [record(EIGHT, { status: 'skipped', note: null }, { isPending: true })])[0]?.doses).toMatchObject([
    { state: 'skipped', description: 'Pulada', isPending: true },
  ]);
});

test('dose das 23:50 tomada às 00:10 fica no dia previsto (B-04)', () => {
  const late = version({ medicationId: 'A', times: ['23:50'] });
  const records = [record(late, taken('2026-12-29T00:10'))];
  const now = '2026-12-29T00:11';
  expect(lines(show([late], records, { now }))).toEqual([['23:50', 'Nome antigo, 1 comprimido: Tomada em 29/12/2026 às 00:10']]);
  expect(lines(show([late], records, { now, day: '2026-12-29' }))).toEqual([['23:50', 'Zinco, 1 comprimido: Prevista']]);
});

test('no minuto do horário ainda é prevista; depois dele, sem registro', () => {
  const at = (now: string) => show([EIGHT], [], { now: `${DAY}T${now}` })[0]?.doses[0]?.description;
  expect([at('08:00'), at('08:01')]).toEqual(['Prevista', 'Sem registro']);
});

test.each<[RecordsKnowledge, string, string]>([
  ['loading', 'Carregando o registro…', 'Carregando o registro…'],
  ['device', 'Sem registro neste aparelho', 'Prevista, sem registro neste aparelho'],
  ['partial', 'Situação desconhecida', 'Situação desconhecida'],
])('registros em %s: nunca "Sem registro" (SEG-08), e o que já chegou aparece', (knowledge, past, future) => {
  const slots = show([EIGHT], knowledge === 'loading' ? null : [], { knowledge });
  expect(slots.map(({ doses }) => doses[0]?.description)).toEqual([past, future]);
  expect(countUnrecorded(slots)).toBe(0);
  expect(show([EIGHT], [record(EIGHT, taken(`${DAY}T08:10`))], { knowledge })[0]?.doses[0]?.description).toBe('Tomada às 08:10');
});

test('o que se sabe dos registros', () => {
  const list = { items: [], isConfirmed: true, unreadableCount: 0, isPartial: false };
  expect(knowledgeOf({ list: null, hasFailed: false })).toBe('loading');
  expect(knowledgeOf({ list, hasFailed: false })).toBe('complete');
  expect(knowledgeOf({ list: { ...list, isConfirmed: false }, hasFailed: false })).toBe('device');
  expect(knowledgeOf({ list: { ...list, unreadableCount: 1 }, hasFailed: false })).toBe('partial');
  expect(knowledgeOf({ list, hasFailed: true })).toBe('partial');
  expect(knowledgeOf({ list: null, hasFailed: true })).toBe('partial');
});

test('a dose registrada continua à vista se o horário saiu da agenda; encerrado, nada mais é previsto (SEG-07)', () => {
  const records = [record(EIGHT, taken(`${DAY}T08:10`))];
  expect(lines(show([EIGHT, stopped(`${DAY}T09:00`)], records)).map(([slot]) => slot)).toEqual(['08:00']);
  const changed = version({ medicationId: 'A', times: ['09:30'], effectiveFrom: `${DAY}T00:00` });
  expect(lines(show([EIGHT, changed], records)).map(([slot]) => slot)).toEqual(['08:00', '09:30']);
});

test('fica de fora: "se necessário", outro dia e remédio que está sendo apagado', () => {
  const asNeeded = asNeededRecordOf(
    { id: 'x', medicationId: 'A', medicationName: 'Zinco', doseLabel: '1', timeZone: ZONE },
    { status: 'taken', takenAt: new Date(`${DAY}T09:00:00-03:00`), note: null },
  );
  const records = [{ ...asNeeded, createdAt: STAMP, updatedAt: STAMP, isPending: false }, record(EIGHT, taken('2026-12-27T08:00'), {}, '2026-12-27')];
  expect(lines(show([EIGHT], records))).toEqual([['08:00', 'Zinco, 1 comprimido: Sem registro'], ['20:00', 'Zinco, 1 comprimido: Prevista']]);
  expect(show([EIGHT], [record(EIGHT, taken(`${DAY}T08:10`))], { medications: [] })).toEqual([]);
});

test('ao viajar, a hora mostrada é a de quando a dose foi registrada; fuso desconhecido não quebra a tela', () => {
  const slots = (timeZone: string) =>
    dayDoses({
      medications: { medications: MEDICATIONS, schedules: [], isConfirmed: true, unreadableCount: 0, isPartial: false },
      records: [record(EIGHT, taken(`${DAY}T08:10`), { timeZone })], knowledge: 'complete', day: DAY, now: `${DAY}T12:00`, timeZone: 'Asia/Tokyo',
    });
  expect(slots(ZONE)[0]?.doses[0]?.description).toBe('Tomada às 08:10');
  expect(slots('Lugar/Nenhum')[0]?.doses[0]?.description).toMatch(/^Tomada (em \d\d\/\d\d\/\d{4} )?às \d\d:\d\d$/);
});
