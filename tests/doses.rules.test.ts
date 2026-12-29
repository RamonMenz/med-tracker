import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, enableNetwork, type Firestore, getDocs, setDoc, updateDoc,
  waitForPendingWrites,
} from 'firebase/firestore';

import { asNeededRecordOf, correctedRecord, type DoseOutcome, recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { dosesCollectionPath, medicationDocPath } from '@/lib/firestore-paths';
import type { DoseInput } from '@/types/models';

import { MEDICATION_ID, validMedication } from '../test-utils/document-cases';
import { version } from '../test-utils/schedules';
import { newDisk } from './support/device-storage';
import { newUid, startEnvironment } from './support/environment';
import { Phone, waitFor } from './support/phone';

// Recarregar os módulos do app não pode trocar o SDK: as instâncias do banco são dele.
jest.mock('firebase/firestore', () => {
  const shared = globalThis as { mockSdk?: unknown };
  return (shared.mockSdk ??= jest.requireActual('firebase/firestore'));
});

const ZONE = 'America/Sao_Paulo';
const DAY = '2026-12-28';
const EXPECTED = expectedDoses([version({ medicationId: MEDICATION_ID, times: ['08:00', '14:00', '20:00'] })], DAY, ZONE);
const at = (time: string) => new Date(`${DAY}T${time}:00-03:00`);
/** A hora do teste não importa: as rules só olham se a dose está no futuro, e a data dela já passou. */
const now = () => new Date();

const taken = (time: string, note: string | null = null): DoseOutcome => ({ status: 'taken', takenAt: at(time), note });
const skipped: DoseOutcome = { status: 'skipped', note: null };
const record = (outcome: DoseOutcome, slot = 0): DoseInput => recordOf(EXPECTED[slot] as (typeof EXPECTED)[number], 'Remédio A', ZONE, outcome);
const DOSE = record(taken('08:10'));

let environment: RulesTestEnvironment;
let uid: string;
let phone: Phone;
let other: Phone;

const asAdmin = (action: (firestore: Firestore) => Promise<unknown>) =>
  environment.withSecurityRulesDisabled(async (context) => void (await action(context.firestore() as unknown as Firestore)));

beforeAll(async () => {
  environment = await startEnvironment();
});
afterAll(() => environment.cleanup());

async function startAccount() {
  uid = newUid();
  phone = new Phone(uid, newDisk());
  other = new Phone(uid, newDisk());
  const createdAt = new Date(0);
  await asAdmin((firestore) => setDoc(doc(firestore, medicationDocPath(uid, MEDICATION_ID)), { ...validMedication, createdAt, updatedAt: createdAt }));
}
beforeEach(async () => {
  jest.spyOn(console, 'error').mockReset().mockImplementation(() => undefined);
  await startAccount();
});
afterEach(async () => {
  await phone.close();
  await other.close();
});

type Summary = Record<string, string>;
const summaryOf = ({ status, takenAt, note }: Pick<DoseInput, 'status' | 'takenAt' | 'note'>) =>
  [status, takenAt === null ? null : new Date(takenAt.getTime() - 3 * 3_600_000).toISOString().slice(11, 16), note].filter(Boolean).join(' ');
const slotOf = (id: string) => (id.startsWith(`${MEDICATION_ID}_`) ? id.slice(-5) : id);

/** O que está no servidor, sem passar pelas rules nem pelo celular. */
async function onServer(): Promise<Summary> {
  let summary: Summary = {};
  await asAdmin(async (firestore) => {
    const { docs } = await getDocs(collection(firestore, dosesCollectionPath(uid)));
    summary = Object.fromEntries(
      docs.map((item) => [slotOf(item.id), summaryOf({ status: item.get('status'), takenAt: item.get('takenAt')?.toDate() ?? null, note: item.get('note') })]),
    );
  });
  return summary;
}

/** O que a tela mostraria, com `*` no que ainda não subiu. */
const onScreen = (device: Phone): Summary | null =>
  device.doses && Object.fromEntries(device.doses.items.map((dose) => [slotOf(dose.id), summaryOf(dose) + (dose.isPending ? '*' : '')]));
const sorted = (summary: Summary | null) => JSON.stringify(summary && Object.entries(summary).sort());
const shows = (device: Phone, expected: Summary) =>
  waitFor(() => sorted(onScreen(device)) === sorted(expected), `na tela: ${JSON.stringify(expected)}`).catch(() =>
    // A comparação mostra o que havia no lugar.
    expect(onScreen(device)).toEqual(expected),
  );

const unsentKeys = (device: Phone) => [...(device.disk?.items.keys() ?? [])].filter((key) => key.includes('/unsent/'));
const allSent = (device: Phone) =>
  waitFor(async () => {
    await waitForPendingWrites(device.firestore);
    return unsentKeys(device).length === 0;
  }, 'fila vazia no aparelho');

const recordOn = (device: Phone, dose: DoseInput) => device.app.doses.recordDose(uid, dose, now());
const correctOn = (device: Phone, dose: DoseInput, outcome: DoseOutcome) => device.app.doses.correctDose(uid, correctedRecord(dose, outcome), now());
const eraseOn = (device: Phone, dose: DoseInput) => device.app.doses.eraseDose(uid, dose.id);

describe('sem internet (RF-26)', () => {
  it('a dose aparece na hora como pendente, sobrevive ao fechamento e sobe uma vez', async () => {
    await phone.open({ online: false });
    await phone.show();
    await recordOn(phone, DOSE);
    await shows(phone, { '08:00': 'taken 08:10*' });

    await phone.open({ online: false });
    await phone.show();
    await shows(phone, { '08:00': 'taken 08:10*' });
    expect(phone.doses).toMatchObject({ isConfirmed: false, unreadableCount: 0, items: [DOSE] });
    expect(await phone.app.unsentRepo.findUnsent(uid)).toEqual(['doses']);
    expect(await onServer()).toEqual({});

    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, { '08:00': 'taken 08:10' });
    expect(await onServer()).toEqual({ '08:00': 'taken 08:10' });
    expect(phone.refusals).toEqual([]);
    expect(await phone.app.unsentRepo.findUnsent(uid)).toBeNull();
  });

  it('o remédio cadastrado, a agenda e a dose dele sobem nessa ordem', async () => {
    await phone.open({ online: false });
    const { id: _id, medicationId: _medicationId, createdAt: _createdAt, ...schedule } = version();
    const medicationId = await phone.app.medications.addMedication(uid, { name: 'Remédio B', note: null }, schedule);
    const [expected] = expectedDoses([version({ medicationId })], DAY, ZONE);
    await recordOn(phone, recordOf(expected as (typeof EXPECTED)[number], 'Remédio B', ZONE, skipped));
    await phone.open({ online: true });
    await phone.show();
    await allSent(phone);
    expect(Object.values(await onServer())).toEqual(['skipped']);
    expect(phone.refusals).toEqual([]);
  });

  it('corrigir e apagar o que já estava no servidor vale na hora, ao reabrir e no servidor', async () => {
    await phone.open({ online: true });
    await phone.show();
    const doses = [DOSE, record(taken('14:05'), 1), record(skipped, 2)] as const;
    for (const dose of doses) await recordOn(phone, dose);
    await allSent(phone);
    await waitFor(() => phone.disk?.items.get(`account/${uid}/confirmed/doses`)?.match(/"slotTime"/g)?.length === 3, 'a cópia');

    await phone.open({ online: false });
    await phone.show();
    await shows(phone, { '08:00': 'taken 08:10', '14:00': 'taken 14:05', '20:00': 'skipped' });
    const createdAt = phone.doses?.items.find(({ id }) => id === DOSE.id)?.createdAt;
    await correctOn(phone, doses[0], taken('08:00', 'com água'));
    await eraseOn(phone, doses[1]);
    await correctOn(phone, doses[2], taken('20:30'));
    const expected = { '08:00': 'taken 08:00 com água', '20:00': 'taken 20:30' };
    const pending = { '08:00': 'taken 08:00 com água*', '20:00': 'taken 20:30*' };
    await shows(phone, pending);
    await phone.open({ online: false });
    await phone.show();
    await shows(phone, pending);
    expect(phone.doses?.unreadableCount).toBe(0);
    expect(phone.doses?.items.find(({ id }) => id === DOSE.id)?.createdAt).toEqual(createdAt);

    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, expected);
    expect(await onServer()).toEqual(expected);
  });

  it('registrar, corrigir, desfazer e registrar de novo: só o último sobe', async () => {
    await phone.open({ online: false });
    await phone.show();
    await recordOn(phone, DOSE);
    await correctOn(phone, DOSE, taken('08:20'));
    await shows(phone, { '08:00': 'taken 08:20*' });
    await eraseOn(phone, DOSE);
    await shows(phone, {});
    await recordOn(phone, record(skipped));
    await shows(phone, { '08:00': 'skipped*' });
    await phone.open({ online: false });
    await phone.show();
    await shows(phone, { '08:00': 'skipped*' });
    const flashes = new Set<string>();
    phone.onDoses = () => flashes.add(onScreen(phone)?.['08:00'] ?? 'nada');
    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, { '08:00': 'skipped' });
    // Enquanto as anteriores são confirmadas, a tela não mostra nenhuma delas.
    expect([...flashes]).toEqual(['skipped*', 'skipped']);
    expect([await onServer(), phone.refusals]).toEqual([{ '08:00': 'skipped' }, []]);
  });

  it('"se necessário": cada registro é um, e a correção pode mudar o dia', async () => {
    await phone.open({ online: false });
    await phone.show();
    const { medicationId, medicationName, doseLabel, timeZone } = DOSE;
    const take = async (time: string) => {
      const id = phone.app.doses.newDoseId(uid);
      const dose = asNeededRecordOf({ id, medicationId, medicationName, doseLabel, timeZone }, { status: 'taken', takenAt: at(time), note: null });
      await recordOn(phone, dose);
      return dose;
    };
    const [first, second] = [await take('10:00'), await take('10:00')];
    await correctOn(phone, second, { status: 'taken', takenAt: new Date('2026-12-27T23:50:00-03:00'), note: null });
    await phone.open({ online: true });
    await phone.show('2026-12-28');
    await allSent(phone);
    await shows(phone, { [first.id]: 'taken 10:00' });
    expect(await onServer()).toEqual({ [first.id]: 'taken 10:00', [second.id]: 'taken 23:50' });
  });
});

test('dois toques seguidos: um registro só, sem aviso', async () => {
  await phone.open({ online: true });
  await phone.show();
  await Promise.all([recordOn(phone, DOSE), recordOn(phone, { ...DOSE, takenAt: new Date(at('08:10').getTime() + 700) })]);
  await allSent(phone);
  expect([await onServer(), phone.refusals]).toEqual([{ '08:00': 'taken 08:10' }, []]);
});

test('gravada no servidor e fechado antes da resposta: não duplica nem reclama', async () => {
  await phone.open({ online: false });
  await recordOn(phone, DOSE);
  const beforeAnswer = new Map(phone.disk?.items);
  await enableNetwork(phone.firestore);
  await allSent(phone);
  await phone.close();
  for (const [key, value] of beforeAnswer) phone.disk?.items.set(key, value);
  await phone.open({ online: true });
  await phone.show();
  await allSent(phone);
  expect([await onServer(), phone.refusals]).toEqual([{ '08:00': 'taken 08:10' }, []]);
});

test('hora no futuro é recusada antes de gravar', async () => {
  await phone.open({ online: false });
  const future = { ...DOSE, takenAt: new Date(Date.now() + 10 * 60_000) };
  await expect(recordOn(phone, future)).rejects.toThrow();
  await expect(phone.app.doses.correctDose(uid, future, now())).rejects.toThrow();
  expect(unsentKeys(phone)).toEqual([]);
});

describe('a mesma dose em dois aparelhos (B-11)', () => {
  beforeEach(async () => {
    await phone.open({ online: false });
    await phone.show();
  });
  async function registerOnOther(outcome: DoseOutcome) {
    await other.open({ online: true });
    await recordOn(other, record(outcome));
    await allSent(other);
  }

  it('vale a que chegou antes, e o app diz o que ficou', async () => {
    await recordOn(phone, DOSE);
    await registerOnOther(skipped);
    await enableNetwork(phone.firestore);
    await waitFor(() => phone.refusals.length === 1, 'o aviso');
    expect(phone.refusals).toMatchObject([{ reason: 'otherRecord', dose: DOSE, saved: { id: DOSE.id, status: 'skipped' } }]);
    await allSent(phone);
    await shows(phone, { '08:00': 'skipped' });
    expect(await onServer()).toEqual({ '08:00': 'skipped' });
  });

  it('só a observação diferente também é outro registro', async () => {
    await recordOn(phone, DOSE);
    await registerOnOther(taken('08:10', 'com água'));
    await enableNetwork(phone.firestore);
    await waitFor(() => phone.refusals.length === 1, 'o aviso');
    expect(phone.refusals).toMatchObject([{ reason: 'otherRecord', saved: { note: 'com água' } }]);
  });

  it('se as duas dizem o mesmo, não há o que avisar', async () => {
    await recordOn(phone, DOSE);
    await registerOnOther(taken('08:10'));
    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, { '08:00': 'taken 08:10' });
    expect(phone.refusals).toEqual([]);
  });

  it.each(['na mesma abertura', 'com o app fechado no meio'])('desfazer ou corrigir o que não subiu não mexe no registro do outro, %s', async (when) => {
    const second = record(taken('14:05'), 1);
    await recordOn(phone, DOSE);
    await eraseOn(phone, DOSE);
    await recordOn(phone, second);
    await correctOn(phone, second, taken('14:30'));
    await registerOnOther(taken('08:40'));
    await recordOn(other, record(skipped, 1));
    await allSent(other);

    if (when === 'na mesma abertura') await enableNetwork(phone.firestore);
    else {
      await phone.open({ online: true });
      await phone.show();
    }
    await allSent(phone);
    const expected = { '08:00': 'taken 08:40', '14:00': 'skipped' };
    await shows(phone, expected);
    expect(await onServer()).toEqual(expected);
    expect(phone.refusals.map(({ reason }) => reason)).toEqual(['otherRecord', 'otherRecord']);

    // Depois do aviso, a pessoa pode corrigir o que ficou.
    await correctOn(phone, DOSE, taken('08:00'));
    await allSent(phone);
    expect(await onServer()).toEqual({ ...expected, '08:00': 'taken 08:00' });
  });

  it('corrigir um registro apagado no outro: descarta, avisa e não o cria de novo', async () => {
    await registerOnOther(taken('08:10'));
    await correctOn(phone, DOSE, taken('08:20'));
    await eraseOn(other, DOSE);
    await allSent(other);
    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, {});
    expect(await onServer()).toEqual({});
    expect(phone.refusals).toMatchObject([{ reason: 'doseGone', dose: { takenAt: at('08:20') } }]);
  });

  it('a correção perdida não impede o registro feito depois dela', async () => {
    await registerOnOther(taken('08:10'));
    await correctOn(phone, DOSE, taken('08:20'));
    await eraseOn(phone, DOSE);
    await recordOn(phone, record(skipped));
    await eraseOn(other, DOSE);
    await allSent(other);
    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, { '08:00': 'skipped' });
    expect(await onServer()).toEqual({ '08:00': 'skipped' });
  });
});

describe('recusa do servidor', () => {
  it.each(['apagado', 'sendo apagado'])('remédio %s em outro aparelho (RF-18): descarta as doses e diz quais', async (state) => {
    await phone.open({ online: false });
    await phone.show();
    await recordOn(phone, DOSE);
    await correctOn(phone, DOSE, taken('08:20'));
    await recordOn(phone, record(skipped, 1));
    await asAdmin((firestore) => {
      const reference = doc(firestore, medicationDocPath(uid, MEDICATION_ID));
      return state === 'apagado' ? deleteDoc(reference) : updateDoc(reference, { status: 'deleting' });
    });
    await enableNetwork(phone.firestore);
    await allSent(phone);
    await shows(phone, {});
    expect(await onServer()).toEqual({});
    // Uma vez por dose, mesmo com duas gravações dela.
    expect(phone.refusals).toMatchObject([
      { reason: 'medicationGone', dose: { slotTime: '08:00' } },
      { reason: 'medicationGone', dose: { slotTime: '14:00' } },
    ]);
  });

  it('com o relógio do celular adiantado: avisa, a dose continua à vista e sobe quando a hora dela chega', async () => {
    const ahead = new Date(Date.now() + 3_600_000);
    const dose = { ...DOSE, takenAt: ahead };
    await phone.open({ online: true });
    await phone.show();
    await phone.app.doses.recordDose(uid, dose, ahead);
    await waitFor(() => phone.refusals.length === 1, 'o aviso');
    expect(phone.refusals).toMatchObject([{ reason: 'kept', dose: { id: DOSE.id } }]);
    // Se sumisse, a tela diria "Sem registro", e a pessoa poderia tomar de novo.
    expect(phone.doses?.items).toMatchObject([{ id: DOSE.id, status: 'taken', isPending: true }]);

    // O que a pessoa fizer com ela espera na mesma fila.
    await phone.app.doses.correctDose(uid, correctedRecord(dose, taken('08:20')), now());
    await shows(phone, { '08:00': 'taken 08:20*' });
    expect(unsentKeys(phone)).toHaveLength(2);
    const [first = ''] = unsentKeys(phone);
    phone.disk?.items.set(first, (phone.disk.items.get(first) ?? '').replace(ahead.toISOString(), at('08:10').toISOString()));
    await phone.open({ online: true });
    await phone.show();
    await allSent(phone);
    await shows(phone, { '08:00': 'taken 08:20' });
  });
});

test('na virada do dia, a cópia do aparelho só mostra o período pedido', async () => {
  await phone.open({ online: true });
  await phone.show();
  await recordOn(phone, DOSE);
  await allSent(phone);
  await waitFor(() => phone.disk?.items.get(`account/${uid}/confirmed/doses`)?.includes('08:00'), 'a cópia');
  await phone.open({ online: false });
  await phone.show('2026-12-29');
  await shows(phone, {});
});

test('registros antigos: só os do período ou do identificador pedido, com a fila do aparelho e sem tocar na cópia dos recentes', async () => {
  const ofDay = (day: string, outcome: DoseOutcome) =>
    recordOf(expectedDoses([version({ medicationId: MEDICATION_ID, times: ['08:00'], effectiveFrom: '2026-01-01T00:00' })], day, ZONE)[0] as (typeof EXPECTED)[number], 'Remédio A', ZONE, outcome);
  const [first, second, later] = ['2026-10-30', '2026-11-28', '2026-11-29'].map((day) => ofDay(day, skipped)) as [DoseInput, DoseInput, DoseInput];
  await phone.open({ online: true });
  await phone.show();
  for (const dose of [first, second, later, DOSE]) await recordOn(phone, dose);
  await allSent(phone);
  const copyKey = `account/${uid}/confirmed/doses`;
  await waitFor(() => phone.disk?.items.get(copyKey)?.includes('08:00'), 'a cópia');
  const copy = phone.disk?.items.get(copyKey);

  const seen: Record<string, string> = {};
  const scopes = { parte: { from: '2026-10-30', to: '2026-11-28' }, antes: { from: null, to: '2026-10-30' }, um: { id: later.id } };
  const stops = Object.entries(scopes).map(([name, scope]) =>
    phone.app.doses.listenToOlderDoses(uid, scope, ({ items, isConfirmed }) => {
      seen[name] = `${isConfirmed} ${items.map(({ day, note, isPending }) => `${day}${note ?? ''}${isPending ? '*' : ''}`).sort().join()}`;
    }, (error) => { throw error; }));
  const expectSeen = (expected: Record<string, string>) => waitFor(() => JSON.stringify(seen, Object.keys(scopes)) === JSON.stringify(expected), 'as listas').catch(() => expect(seen).toEqual(expected));
  await expectSeen({ parte: 'true 2026-10-30,2026-11-28', antes: 'true 2026-10-30', um: 'true 2026-11-29' });

  await correctOn(phone, later, { status: 'skipped', note: ' enjoo' });
  await allSent(phone);
  await expectSeen({ parte: 'true 2026-10-30,2026-11-28', antes: 'true 2026-10-30', um: 'true 2026-11-29 enjoo' });
  stops.forEach((stop) => stop());
  expect(phone.disk?.items.get(copyKey)).toBe(copy);
});

test('só um remédio: as regras aceitam a consulta, e o que ainda não subiu do outro fica de fora', async () => {
  const createdAt = new Date(0);
  await asAdmin((firestore) => setDoc(doc(firestore, medicationDocPath(uid, 'outro')), { ...validMedication, createdAt, updatedAt: createdAt }));
  const ofOther = recordOf(
    expectedDoses([version({ medicationId: 'outro', times: ['08:00', '14:00'] })], DAY, ZONE)[0] as (typeof EXPECTED)[number], 'Remédio B', ZONE, skipped,
  );
  await phone.open({ online: true });
  await phone.show();
  await recordOn(phone, DOSE);
  await recordOn(phone, ofOther);
  await allSent(phone);

  let seen = '';
  const stop = phone.app.doses.listenToOlderDoses(uid, { from: DAY, to: null, medicationId: 'outro' }, ({ items, isConfirmed }) => {
    seen = `${isConfirmed} ${items.map(({ id, isPending }) => id + (isPending ? '*' : '')).sort().join()}`;
  }, (error) => { throw error; });
  const expectSeen = (expected: string) => waitFor(() => seen === expected, expected).catch(() => expect(seen).toBe(expected));
  await expectSeen(`true ${ofOther.id}`);
  await phone.flipNetwork();
  await recordOn(phone, record(skipped, 1));
  await correctOn(phone, ofOther, { status: 'skipped', note: 'enjoo' });
  await expectSeen(`false ${ofOther.id}*`);
  stop();
});

describe('navegador, em que o SDK guarda a fila', () => {
  beforeEach(async () => {
    phone = new Phone(uid, null);
    await phone.open({ online: false });
    await phone.show();
  });

  it('registrar, corrigir e desfazer sem internet aparece na hora e sobe', async () => {
    const second = record(taken('14:05'), 1);
    await recordOn(phone, DOSE);
    await eraseOn(phone, DOSE);
    await recordOn(phone, second);
    await correctOn(phone, second, skipped);
    await shows(phone, { '14:00': 'skipped*' });
    await enableNetwork(phone.firestore);
    await shows(phone, { '14:00': 'skipped' });
    expect([await onServer(), phone.refusals]).toEqual([{ '14:00': 'skipped' }, []]);
  });

  it('a correção enviada junto vale sobre o registro do outro, sem aviso: é o limite anotado no plano', async () => {
    await recordOn(phone, DOSE);
    await correctOn(phone, DOSE, taken('08:20'));
    await other.open({ online: true });
    await recordOn(other, record(skipped));
    await allSent(other);
    await enableNetwork(phone.firestore);
    await waitForPendingWrites(phone.firestore);
    await phone.app.unsentWrites.settleAnsweredWrites();
    await shows(phone, { '08:00': 'taken 08:20' });
    expect(phone.refusals).toEqual([]);
  });

  it('dose registrada antes em outro aparelho: vale a de lá, e o app avisa', async () => {
    await recordOn(phone, DOSE);
    await other.open({ online: true });
    await recordOn(other, record(skipped));
    await allSent(other);
    await enableNetwork(phone.firestore);
    await waitFor(() => phone.refusals.length === 1, 'o aviso');
    await shows(phone, { '08:00': 'skipped' });
    expect(phone.refusals).toMatchObject([{ reason: 'otherRecord', saved: { status: 'skipped' } }]);
  });
});

test('uso ao acaso com dois aparelhos: nenhuma dose se perde ou aparece em dobro (META-3)', async () => {
  const seed = Number(process.env.SEED ?? Date.now() % 100_000);
  let state = seed;
  const random = (limit: number) => {
    state = (state * 48271) % 2147483647;
    return state % limit;
  };
  let checked = 0;
  for (let round = 0; round < 12; round += 1) {
    if (round > 0) await startAccount();
    const steps: string[] = [];
    /** O que o celular principal quis por último, por dose. `null`: nenhum registro. */
    const wanted = new Map<string, string | null>();
    /** Registros do outro aparelho em que o principal mexeu depois de vê-los. */
    const seen = new Set<string>();
    /** Doses com mudança possivelmente reenviada depois de já aceita: o limite anotado no plano. */
    const resent = new Set<string>();
    const asNeeded = new Map<string, DoseInput>();
    const recordedOnOther = new Map<string, string>();
    const sameAccount = [phone, other];

    /** Fechar no meio de um envio pode repeti-lo depois. */
    const interrupt = async (device: Phone, action: () => Promise<void>) => {
      if (device === phone) {
        for (const key of unsentKeys(phone)) {
          const [write] = JSON.parse(phone.disk?.items.get(key) ?? '[]') as { id: string; kind: string }[];
          if (write && write.kind !== 'create') resent.add(write.id);
        }
      }
      await action();
      await device.show();
    };

    for (const device of sameAccount) {
      await device.open({ online: random(2) === 0 });
      await device.show();
    }
    for (let step = 0; step < 24; step += 1) {
      const device = random(3) === 0 ? other : phone;
      const action = random(8);
      // Um envia por vez: o emulador aceita duas criações do mesmo documento quando chegam juntas.
      const rival = device === phone ? other : phone;
      if (rival.isOnline) await allSent(rival);
      const tag = `r${round}p${step}`;
      steps.push(`${device === phone ? 'A' : 'B'}${action}`);
      if (action === 0) await interrupt(device, () => device.open({ online: random(2) === 0 }));
      else if (action === 1) await interrupt(device, () => device.enter({ online: random(2) === 0 }));
      else if (action === 2) await device.flipNetwork();
      else if (action === 3 && device === phone) {
        const known = [...asNeeded.values()][random(4)];
        const outcome = { status: 'taken', takenAt: at('10:00'), note: tag } as const;
        if (known && random(2) === 0) {
          await eraseOn(phone, known);
          asNeeded.delete(known.id);
        } else if (known) {
          asNeeded.set(known.id, correctedRecord(known, outcome));
          await correctOn(phone, known, outcome);
        } else {
          const { medicationId, medicationName, doseLabel, timeZone } = DOSE;
          const dose = asNeededRecordOf({ id: phone.app.doses.newDoseId(uid), medicationId, medicationName, doseLabel, timeZone }, outcome);
          asNeeded.set(dose.id, dose);
          await recordOn(phone, dose);
        }
      } else {
        const slot = random(EXPECTED.length);
        const dose = record(random(3) === 0 ? { status: 'skipped', note: tag } : taken('08:10', tag), slot);
        // Sem a lista, a tela não oferece o registro.
        if (device.doses === null) continue;
        const shown = device.doses.items.find(({ id }) => id === dose.id);
        if (device === other) {
          // Só registra, e só o que a tela dele mostra sem registro.
          if (shown) continue;
          await recordOn(other, dose);
          recordedOnOther.set(tag, dose.id);
        } else {
          if (shown?.note) seen.add(shown.note);
          if (shown && random(2) === 0) {
            await eraseOn(phone, dose);
            wanted.set(dose.id, null);
          } else {
            await (shown ? phone.app.doses.correctDose(uid, dose, now()) : recordOn(phone, dose));
            wanted.set(dose.id, tag);
          }
        }
      }
      if (random(3) === 0) await new Promise((resolve) => setTimeout(resolve, random(15)));
    }

    for (const device of [other, phone]) {
      if (phone.isOnline) await allSent(phone);
      await interrupt(device, () => device.open({ online: true }));
      await allSent(device);
    }
    const context = `semente ${seed}, rodada ${round}, passos ${steps.join(' ')}`;
    const saved = await onServer();
    const noteOf = (id: string) => saved[slotOf(id)]?.split(' ').at(-1) ?? null;
    for (const device of sameAccount) {
      await waitFor(() => sorted(onScreen(device)) === sorted(saved), `telas iguais ao servidor: ${context}`);
      expect([context, device.refusals.filter(({ reason }) => reason !== 'otherRecord')]).toEqual([context, []]);
    }

    const warnedAbout = (device: Phone) => device.refusals.flatMap(({ dose }) => (dose ? [dose] : []));
    for (const { id } of EXPECTED) {
      const final = noteOf(id);
      const last = wanted.get(id);
      const isFromOther = final !== null && recordedOnOther.has(final);
      const wasWarned = warnedAbout(phone).some((dose) => dose.id === id);
      if (last === undefined || wasWarned || (last === null && isFromOther)) continue;
      // Sem aviso, vale o que a pessoa quis por último neste celular.
      checked += 1;
      expect([context, id, final]).toEqual([context, id, last]);
    }
    for (const [tag, id] of recordedOnOther) {
      const wasWarned = warnedAbout(other).some(({ note }) => note === tag);
      if (noteOf(id) !== tag && !wasWarned && !seen.has(tag) && !resent.has(id)) throw new Error(`dose do outro aparelho perdida: ${tag}, ${context}`);
    }
    const inDatabase = Object.keys(saved).filter((id) => !id.includes(':')).sort();
    expect([context, inDatabase]).toEqual([context, [...asNeeded.keys()].sort()]);
    for (const [id, { note }] of asNeeded) expect([context, noteOf(id)]).toEqual([context, note]);
    for (const device of sameAccount) await device.close();
  }
  // A conferência não pode ter ficado vazia.
  expect(checked).toBeGreaterThan(3);
}, 90_000);

