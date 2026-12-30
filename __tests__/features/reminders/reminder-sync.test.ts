import { instantOf } from '@/domain/schedule';
import { reminderContent } from '@/features/reminders/reminder-content';
import { reminderSync } from '@/features/reminders/reminder-sync';
import type { Schedule } from '@/types/models';

import { version } from '../../../test-utils/schedules';

const ZONE = 'America/Sao_Paulo';
const TODAY = '2026-12-28';
const MEDICATIONS = [{ id: 'B', name: 'Remédio Bê' }, { id: 'A', name: 'Remédio Á' }];
const A = version();
const B = version({ medicationId: 'B', doseLabel: '10 gotas' });

type Options = { schedules?: Schedule[]; records?: string[]; showsMedications?: boolean; medications?: typeof MEDICATIONS };
const sync = ({ schedules = [A, B], records = [], showsMedications = true, medications = MEDICATIONS }: Options = {}) =>
  reminderSync({
    uid: 'pessoa', medications, schedules, showsMedications, timeZone: ZONE, now: instantOf(TODAY, '07:40', ZONE),
    records: records.map((id) => ({ id, day: id.split('_')[1] ?? '' })),
  });
const bodies = (options: Options) => sync(options).reminders.map(({ id, content }) => [id, content.body]);

const names = (count: number) => new Map(Array.from({ length: count }, (_, index) => [`m${index}`, `Remédio ${index}`]));
const contentOf = (count: number) =>
  reminderContent('08:00', [...names(count).keys()].map((medicationId) => ({ medicationId, doseLabel: '1 comprimido' })), { names: names(count), isLastBeforeOpening: false });

describe('texto do aviso', () => {
  it('cita até cinco remédios e conta o resto', () => {
    const five = [0, 1, 2, 3, 4].map((index) => `Remédio ${index}, 1 comprimido`).join('\n');
    expect(contentOf(5)).toEqual({ title: 'Hora do remédio: 08:00', body: five });
    expect(contentOf(7).body).toBe(`${five}\ne mais 2`);
  });

  it('um só aviso por horário, com os remédios em ordem de nome (RF-31)', () => {
    expect(sync().reminders).toEqual([
      {
        id: 'daily-08:00',
        content: { title: 'Hora do remédio: 08:00', body: 'Remédio Á, 1 comprimido\nRemédio Bê, 10 gotas' },
        data: { uid: 'pessoa', slotTime: '08:00' },
        trigger: { type: 'daily' },
      },
    ]);
  });

  it('com o nome desligado, nem o texto nem os dados citam o remédio (RF-35)', () => {
    const { reminders, missingAt } = sync({ showsMedications: false });
    expect(reminders[0]?.content).toEqual({ title: 'Hora do remédio: 08:00', body: null });
    expect(JSON.stringify([reminders, missingAt({ day: TODAY, slotTime: '08:00' })])).not.toMatch(/Remédio Á|comprimido|gotas|"A"|"B"/);
  });

  it('só o último aviso com data pede para abrir o app, com ou sem o nome', () => {
    const schedules = [version({ endDate: '2027-12-31' })];
    const reopen = 'Abra o app para continuar recebendo os lembretes.';
    const all = bodies({ schedules });
    expect(all).toHaveLength(60);
    expect(all.filter(([, body]) => body?.includes(reopen))).toEqual([all.at(-1)]);
    expect(all.at(-1)).toEqual(['date-2027-02-25-08:00', `Remédio Á, 1 comprimido\n${reopen}`]);
    expect(bodies({ schedules, showsMedications: false }).at(-1)?.[1]).toBe(reopen);
  });
});

describe('dose já registrada (RF-34)', () => {
  const next = (options: Options) => bodies(options)[0];

  it('com todas, o horário de hoje não avisa; com uma, o aviso cita a que falta; sem o registro, volta ao que era', () => {
    expect(next({ records: [`A_${TODAY}_08:00`, `B_${TODAY}_08:00`] })?.[0]).toBe('date-2026-12-29-08:00');
    expect(next({ records: [`A_${TODAY}_08:00`] })).toEqual([`date-${TODAY}-08:00`, 'Remédio Bê, 10 gotas']);
    expect(next({})?.[0]).toBe('daily-08:00');
  });

  it('diz ao aparelho os horários sem nada a registrar, de qualquer dia', () => {
    const records = [`A_${TODAY}_08:00`, 'A_2026-12-27_08:00', 'B_2026-12-27_08:00', 'apagado_2026-12-26_08:00'];
    expect(sync({ records }).doneSlots).toEqual([{ day: '2026-12-27', slotTime: '08:00' }]);
  });

  it('num aviso que já tocou, diz o que falta', () => {
    const { missingAt } = sync({ records: ['A_2026-12-27_08:00', `A_${TODAY}_08:00`, `B_${TODAY}_08:00`] });
    expect(missingAt({ day: '2026-12-27', slotTime: '08:00' })?.body).toBe('Remédio Bê, 10 gotas');
    expect(missingAt({ day: TODAY, slotTime: '08:00' })).toBeNull();
    expect(missingAt({ day: TODAY, slotTime: '09:00' })).toBeNull();
  });
});

it('a agenda que sobrou de um remédio apagado não gera aviso', () => {
  expect(bodies({ medications: [{ id: 'A', name: 'Remédio Á' }] })).toEqual([['daily-08:00', 'Remédio Á, 1 comprimido']]);
  expect(sync({ medications: [] }).reminders).toEqual([]);
});
