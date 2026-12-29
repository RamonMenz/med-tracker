import { type DoseDraft, openRecord, readCorrection } from '@/features/doses/dose-correction';
import type { Dose } from '@/types/models';

const NOW = new Date('2026-12-29T15:00:00Z');
const DOSE: Dose = {
  id: 'A_2026-12-28_23:50', medicationId: 'A', medicationName: 'Remédio A', doseLabel: '1 comprimido', day: '2026-12-28', slotTime: '23:50',
  scheduledFor: new Date('2026-12-29T02:50:00Z'), status: 'taken', takenAt: new Date('2026-12-29T03:10:27Z'), timeZone: 'America/Sao_Paulo',
  note: 'com leite', createdAt: NOW, updatedAt: NOW,
};
const SKIPPED: Dose = { ...DOSE, status: 'skipped', takenAt: null, note: null };
const AS_NEEDED: Dose = { ...DOSE, id: 'x', day: '2026-12-29', slotTime: null, scheduledFor: null };
const correct = (dose: Dose, changes: Partial<DoseDraft>) => readCorrection(dose, { ...openRecord(dose, '2026-12-29'), ...changes }, NOW);

it('abre com o que está registrado, no relógio de quando foi registrado', () => {
  expect(openRecord(DOSE, '2026-12-29')).toEqual({ status: 'taken', day: '2026-12-29', time: '00:10', note: 'com leite' });
  expect(openRecord(SKIPPED, '2026-12-29')).toEqual({ status: 'skipped', day: null, time: null, note: '' });
  expect(openRecord(SKIPPED, '2026-12-28')).toMatchObject({ day: '2026-12-28', time: null });
});

it('sem mudança, não há o que gravar; mudando só a observação, a hora fica igual até nos segundos', () => {
  expect(correct(DOSE, {})).toEqual({ errors: null, record: null });
  expect(correct(DOSE, { note: '  com leite ' })).toEqual({ errors: null, record: null });
  expect(correct(SKIPPED, { time: '10:00' })).toEqual({ errors: null, record: null });
  expect(correct(DOSE, { note: ' ' })).toMatchObject({ record: { note: null, takenAt: DOSE.takenAt } });
});

it('troca entre tomada e pulada, e o dia da dose prevista não muda', () => {
  expect(correct(DOSE, { status: 'skipped' })).toMatchObject({ record: { status: 'skipped', takenAt: null, day: '2026-12-28', note: 'com leite' } });
  expect(correct(SKIPPED, { status: 'taken', day: '2026-12-29', time: '00:05' })).toMatchObject({
    record: { id: DOSE.id, status: 'taken', takenAt: new Date('2026-12-29T03:05:00Z'), day: '2026-12-28', slotTime: '23:50' },
  });
});

it('em "se necessário", o dia acompanha a hora', () => {
  expect(correct(AS_NEEDED, { day: '2026-12-28', time: '22:00' })).toMatchObject({ record: { id: 'x', day: '2026-12-28', takenAt: new Date('2026-12-29T01:00:00Z') } });
});

it('recusa o que falta, a hora que não chegou e a observação longa', () => {
  expect(correct(SKIPPED, { status: 'taken' })).toEqual({ errors: { day: 'Escolha o dia.', time: 'Informe a hora.' } });
  expect(correct(DOSE, { time: '12:01' })).toEqual({ errors: { time: 'Essa hora ainda não chegou.' } });
  expect(correct(DOSE, { time: '12:00' })).toMatchObject({ errors: null });
  expect(correct(DOSE, { day: '2026-12-30', time: '00:00' })).toEqual({ errors: { time: 'Essa hora ainda não chegou.' } });
  expect(correct(DOSE, { note: 'a'.repeat(281) })).toEqual({ errors: { note: 'A observação deve ter no máximo 280 letras.' } });
});

it('com o relógio de outro aparelho adiantado, dá para corrigir a observação sem mexer na hora', () => {
  const ahead = { ...DOSE, takenAt: new Date('2026-12-29T15:04:00Z') };
  expect(correct(ahead, { note: 'outra' })).toMatchObject({ errors: null, record: { note: 'outra', takenAt: ahead.takenAt } });
});
