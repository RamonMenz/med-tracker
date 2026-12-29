import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, disableNetwork, doc, enableNetwork, type Firestore, getDocs, setDoc, updateDoc,
  waitForPendingWrites,
} from 'firebase/firestore';

import { medicationUse } from '@/domain/medication-use';
import { accountDeletionDocPath, medicationDocPath, medicationsCollectionPath, schedulesCollectionPath } from '@/lib/firestore-paths';
import type { ScheduleInput } from '@/types/models';

import { validSchedule } from '../test-utils/document-cases';
import { disk } from './support/device-storage';
import { newUid, startEnvironment } from './support/environment';
import { Phone, waitFor } from './support/phone';

jest.mock('@/services/firebase', () => ({
  currentFirestore: () => (globalThis as { mockFirestore?: unknown }).mockFirestore,
}));
// Recarregar os módulos do app não pode trocar o SDK: as instâncias do banco são dele.
jest.mock('firebase/firestore', () => {
  const shared = globalThis as { mockSdk?: unknown };
  return (shared.mockSdk ??= jest.requireActual('firebase/firestore'));
});

const { medicationId: _medicationId, ...SCHEDULE } = validSchedule as ScheduleInput;
const text = (name: string) => ({ name, note: null });

let environment: RulesTestEnvironment;
let phone: Phone;
let uid: string;
let log: jest.SpyInstance;

beforeAll(async () => {
  environment = await startEnvironment();
});

afterAll(() => environment.cleanup());

beforeEach(() => {
  log = jest.spyOn(console, 'error').mockReset().mockImplementation(() => undefined);
  disk.items.clear();
  disk.problem = null;
  uid = newUid();
  phone = new Phone(uid);
});

afterEach(() => phone.close());

/** O que está no servidor, sem passar pelas rules nem pelo celular. */
async function onServer() {
  let names: string[] = [];
  let schedules: { medicationId: string; times: string[] }[] = [];
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore() as unknown as Firestore;
    names = (await getDocs(collection(firestore, medicationsCollectionPath(uid)))).docs.map((item) => String(item.get('name')));
    schedules = (await getDocs(collection(firestore, schedulesCollectionPath(uid)))).docs.map(
      (item) => item.data() as (typeof schedules)[number],
    );
  });
  return { names: names.sort(), schedules };
}

const asAdmin = (action: (firestore: Firestore) => Promise<unknown>) =>
  environment.withSecurityRulesDisabled(async (context) => void (await action(context.firestore() as unknown as Firestore)));

const unsentKeys = () => [...disk.items.keys()].filter((key) => key.includes('/unsent/'));
const allSent = () => waitFor(async () => {
  await waitForPendingWrites(phone.firestore);
  return unsentKeys().length === 0;
}, 'fila vazia no aparelho');
const shown = (...names: string[]) => waitFor(() => phone.names()?.join() === names.join(), `na tela: ${names}`);

test('cadastro sem internet aparece na hora, sobrevive ao fechamento e sobe uma vez', async () => {
  await phone.open({ online: false });
  await phone.show();
  await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
  await shown('Remédio A*');
  expect(phone.list).toMatchObject({ isConfirmed: false, unreadableCount: 0, schedules: [{ times: ['08:00', '20:00'], isPending: true }] });

  await phone.open({ online: false });
  await phone.show();
  await shown('Remédio A*');
  expect(await onServer()).toEqual({ names: [], schedules: [] });

  await enableNetwork(phone.firestore);
  await allSent();
  await shown('Remédio A');
  await phone.open({ online: true });
  await phone.show();
  await waitFor(() => phone.list?.isConfirmed, 'resposta do servidor');
  const { names, schedules } = await onServer();
  expect([names, schedules.length, phone.refusals]).toEqual([['Remédio A'], 1, []]);
});

test('perder o acesso e entrar de novo na mesma conta, sem fechar o app, também envia a fila', async () => {
  await phone.open({ online: false });
  await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
  await phone.enter({ online: true });
  await phone.show();
  await allSent();
  expect((await onServer()).names).toEqual(['Remédio A']);
});

test('gravado no servidor e fechado antes da resposta: não duplica, não reclama e não desfaz a mudança de outro aparelho', async () => {
  await phone.open({ online: false });
  const id = await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
  const beforeAnswer = new Map(disk.items);
  await enableNetwork(phone.firestore);
  await allSent();
  await asAdmin((firestore) => updateDoc(doc(firestore, medicationDocPath(uid, id)), { name: 'Corrigido em outro' }));

  await phone.close();
  for (const [key, value] of beforeAnswer) disk.items.set(key, value);
  await phone.open({ online: true });
  await phone.show();
  await allSent();
  await shown('Corrigido em outro');
  const { names, schedules } = await onServer();
  expect([names, schedules.length, phone.refusals]).toEqual([['Corrigido em outro'], 1, []]);
});

test('nome e agenda mudam juntos, e das versões gravadas juntas vale a última, também depois de confirmadas', async () => {
  await phone.open({ online: true });
  await phone.show();
  // Repetir pega uma ordem errada que só apareceria às vezes.
  for (let round = 0; round < 6; round += 1) {
    const id = await phone.app.medications.addMedication(uid, text(`Remédio ${round}`), { ...SCHEDULE, effectiveFrom: '2027-01-05T00:00' });
    await phone.app.medications.changeMedication(uid, id, {
      text: text(`Mudado ${round}`),
      schedules: [
        { ...SCHEDULE, kind: 'stopped', times: [], weekdays: null, intervalHours: null, endDate: null, effectiveFrom: '2026-12-28T10:00' },
        { ...SCHEDULE, effectiveFrom: '2027-01-10T00:00' },
      ],
    });
    const versions = () => (phone.list?.schedules ?? []).filter(({ medicationId }) => medicationId === id);
    const stageNow = () => medicationUse(versions(), '2026-12-28T10:00');
    const expected = { stage: 'upcoming', schedule: { effectiveFrom: '2027-01-10T00:00' } };
    await waitFor(() => versions().length === 3, 'as três versões');
    expect(stageNow()).toMatchObject(expected);
    await waitFor(() => versions().every(({ isPending }) => !isPending), 'confirmadas');
    expect(stageNow()).toMatchObject(expected);
    expect(new Set(versions().map(({ createdAt }) => createdAt.getTime())).size).toBe(2);
    await shown(...Array.from({ length: round + 1 }, (_, index) => `Mudado ${index}`));
  }
  expect(phone.refusals).toEqual([]);
});

test.each([
  ['com o relógio certo', 0],
  ['com o relógio do celular uma hora atrasado', 3_600_000],
])('encerrar e retomar sem internet vale na hora e ao reabrir, %s', async (_name, delay) => {
  await phone.open({ online: true });
  await phone.show();
  const id = await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
  await allSent();
  await disableNetwork(phone.firestore);
  const realNow = Date.now.bind(Date);
  jest.spyOn(Date, 'now').mockImplementation(() => realNow() - delay);

  const stop: Omit<ScheduleInput, 'medicationId'> = { ...SCHEDULE, kind: 'stopped', times: [], weekdays: null, intervalHours: null, endDate: null };
  const stage = () => medicationUse(phone.list?.schedules ?? [], `${SCHEDULE.effectiveFrom.slice(0, 10)}T23:59`).stage;
  const isShowing = (count: number, expected: string) =>
    waitFor(() => phone.list?.schedules.length === count && stage() === expected, `${count} versões, ${expected}`);
  await phone.app.medications.changeMedication(uid, id, { schedules: [stop] });
  await isShowing(2, 'ended');
  // Várias seguidas: ao reabrir, todas voltam à fila no mesmo instante.
  for (let round = 0; round < 4; round += 1) {
    await phone.app.medications.changeMedication(uid, id, { schedules: [SCHEDULE] });
    await phone.app.medications.changeMedication(uid, id, { schedules: [stop] });
  }
  await isShowing(10, 'ended');
  await phone.open({ online: false });
  await phone.show();
  await isShowing(10, 'ended');

  jest.mocked(Date.now).mockRestore();
  await enableNetwork(phone.firestore);
  await allSent();
  await waitFor(() => phone.list?.isConfirmed && phone.list.schedules.every(({ isPending }) => !isPending), 'tudo confirmado');
  await isShowing(10, 'ended');
});

test('mudanças seguidas sobem na ordem, e a feita logo ao reabrir vence as que esperavam (E-202)', async () => {
  await phone.open({ online: false });
  const id = await phone.app.medications.addMedication(uid, text('Primeiro'), SCHEDULE);
  await phone.app.medications.changeMedication(uid, id, { text: text('Segundo') });
  // O relógio do aparelho volta: a ordem não depende dele.
  jest.spyOn(Date, 'now').mockReturnValue(1);
  await phone.app.medications.changeMedication(uid, id, { text: text('Terceiro') });
  await phone.open({ online: false });
  await phone.show();
  await shown('Terceiro*');

  await phone.open({ online: true });
  // Sem esperar a retomada, como num toque rápido.
  await phone.app.medications.changeMedication(uid, id, { text: text('Quarto') });
  jest.mocked(Date.now).mockRestore();
  await phone.app.medications.changeMedication(uid, id, { schedules: [{ ...SCHEDULE, times: ['09:00'] }] });
  await phone.show();
  await allSent();
  await shown('Quarto');
  const { names, schedules } = await onServer();
  expect(names).toEqual(['Quarto']);
  expect(schedules.map(({ times }) => times.join()).sort()).toEqual(['08:00,20:00', '09:00']);
});

describe('recusa do servidor', () => {
  it.each(['apagado', 'sendo apagado'])('remédio %s em outro aparelho: descarta a mudança e avisa', async (state) => {
    await phone.open({ online: true });
    const id = await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
    await allSent();
    await disableNetwork(phone.firestore);
    await phone.app.medications.changeMedication(uid, id, { text: text('Mudança atrasada') });
    await phone.app.medications.changeMedication(uid, id, { schedules: [SCHEDULE] });
    await asAdmin((firestore) => {
      const reference = doc(firestore, medicationDocPath(uid, id));
      return state === 'apagado' ? deleteDoc(reference) : updateDoc(reference, { status: 'deleting' });
    });
    await enableNetwork(phone.firestore);
    await waitFor(() => phone.refusals.length === 2, 'os avisos');
    expect(phone.refusals).toEqual(['medicationGone', 'medicationGone']);
    expect(unsentKeys()).toEqual([]);
    expect((await onServer()).names).toEqual(state === 'apagado' ? [] : ['Remédio A']);
  });

  it('sem motivo conhecido: avisa, guarda, conta ao sair e tenta de novo na próxima abertura', async () => {
    const marker = accountDeletionDocPath(uid);
    await asAdmin((firestore) => setDoc(doc(firestore, marker), {}));
    await phone.open({ online: true });
    await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
    await waitFor(() => phone.refusals.length === 1, 'o aviso');
    expect(phone.refusals).toEqual(['kept']);
    expect(await phone.app.unsentRepo.findUnsent(uid)).toEqual(['remédios', 'horários']);

    await asAdmin((firestore) => deleteDoc(doc(firestore, marker)));
    await phone.open({ online: true });
    await phone.show();
    await allSent();
    expect((await onServer()).names).toEqual(['Remédio A']);
    expect(await phone.app.unsentRepo.findUnsent(uid)).toBeNull();
  });
});

describe('cópia do que o servidor confirmou', () => {
  async function useOnline(...names: string[]) {
    await phone.open({ online: true });
    await phone.show();
    const ids = [];
    for (const name of names) ids.push(await phone.app.medications.addMedication(uid, text(name), SCHEDULE));
    await allSent();
    await waitFor(() => names.every((name) => disk.items.get(`account/${uid}/confirmed/medications`)?.includes(name)), 'a cópia');
    await waitFor(
      () => (JSON.parse(disk.items.get(`account/${uid}/confirmed/schedules`) ?? '[]') as unknown[]).length === names.length,
      'a cópia das agendas',
    );
    return { ids, list: phone.list };
  }

  it('aberto sem internet, mostra tudo igual, e dá para mudar e cadastrar', async () => {
    const { ids, list } = await useOnline('Remédio A', 'Remédio B');
    await phone.open({ online: false });
    await phone.show();
    await shown('Remédio A', 'Remédio B');
    const byId = (items: { id: string }[] = []) => [...items].sort((a, b) => a.id.localeCompare(b.id));
    expect(phone.list?.isConfirmed).toBe(false);
    expect(byId(phone.list?.medications)).toEqual(byId(list?.medications));
    expect(byId(phone.list?.schedules)).toEqual(byId(list?.schedules));

    await phone.app.medications.changeMedication(uid, ids[0] ?? '', { text: text('Remédio A novo') });
    await phone.app.medications.addMedication(uid, text('Remédio C'), SCHEDULE);
    await shown('Remédio A novo*', 'Remédio B', 'Remédio C*');
    await phone.open({ online: false });
    await phone.show();
    await shown('Remédio A novo*', 'Remédio B', 'Remédio C*');
    // A mudança só traz o nome; o resto vem da cópia.
    expect(phone.list?.medications.find(({ id }) => id === ids[0])?.createdAt).toEqual(
      list?.medications.find(({ id }) => id === ids[0])?.createdAt,
    );
    expect(phone.list?.unreadableCount).toBe(0);

    await enableNetwork(phone.firestore);
    await allSent();
    expect((await onServer()).names).toEqual(['Remédio A novo', 'Remédio B', 'Remédio C']);
  });

  it('o que mudou em outro aparelho substitui a cópia quando o servidor responde', async () => {
    const { ids } = await useOnline('Remédio A', 'Remédio B');
    await phone.close();
    await asAdmin((firestore) => deleteDoc(doc(firestore, medicationDocPath(uid, ids[0] ?? ''))));
    await phone.open({ online: true });
    await phone.show();
    await waitFor(() => phone.list?.isConfirmed, 'resposta do servidor');
    expect(phone.names()).toEqual(['Remédio B']);
    await waitFor(() => !disk.items.get(`account/${uid}/confirmed/medications`)?.includes('Remédio A'), 'a cópia nova');
    await phone.open({ online: false });
    await phone.show();
    await shown('Remédio B');
  });

  it('só guarda na cópia o que o servidor confirmou', async () => {
    const { ids } = await useOnline('Remédio A');
    const store = jest.spyOn(disk.items, 'set');
    await phone.app.medications.changeMedication(uid, ids[0] ?? '', { text: text('Remédio B') });
    await allSent();
    await waitFor(() => disk.items.get(`account/${uid}/confirmed/medications`)?.includes('Remédio B'), 'a cópia');
    const copies = store.mock.calls.filter(([key]) => key.includes('/confirmed/')).map(([, content]) => content);
    store.mockRestore();
    expect(copies.filter((content) => content.includes('"isPending":true'))).toEqual([]);
  });

  it('sem cópia e sem servidor, não afirma que a lista está vazia', async () => {
    await phone.open({ online: false });
    await phone.show();
    await waitFor(() => phone.list, 'a lista do aparelho');
    expect(phone.list).toEqual({ medications: [], schedules: [], isConfirmed: false, unreadableCount: 0 });
  });

  it('apagar os dados da conta tira tudo, e só o que é da conta', async () => {
    await useOnline('Remédio A');
    await disableNetwork(phone.firestore);
    await phone.app.medications.addMedication(uid, text('Remédio B'), SCHEDULE);
    disk.items.set('theme', 'dark');
    disk.items.set('account-deletion', '{}');
    await phone.leave();
    await phone.app.accountData.eraseAccountData();
    expect([...disk.items.keys()]).toEqual(['theme', 'account-deletion']);
  });
});

describe('problemas no armazenamento do aparelho', () => {
  it.each(['fails', 'hangs'] as const)('%s: o app lista, grava e envia do mesmo jeito', async (problem) => {
    disk.problem = problem;
    await phone.open({ online: true });
    await phone.show();
    await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
    await waitForPendingWrites(phone.firestore);
    await shown('Remédio A');
    expect((await onServer()).names).toEqual(['Remédio A']);
    // Sem conseguir ler, não dá para dizer que não há nada por enviar.
    expect(await phone.app.unsentRepo.findUnsent(uid)).toEqual([]);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secreto');
  });

  it('gravação ilegível fica guardada, não segura as outras e conta ao sair', async () => {
    const broken = `account/${uid}/unsent/1`;
    disk.items.set(broken, '[{"collection":"medications","id":"x","kind":"create","data":{"name":""}}]');
    await phone.open({ online: false });
    await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
    await phone.open({ online: true });
    await phone.show();
    await waitFor(() => unsentKeys().join() === broken, 'a outra enviada');
    expect((await onServer()).names).toEqual(['Remédio A']);
    expect(await phone.app.unsentRepo.findUnsent(uid)).toEqual([]);
  });

  it('cópia ilegível é ignorada', async () => {
    disk.items.set(`account/${uid}/confirmed/medications`, 'não é json');
    await phone.open({ online: true });
    await phone.show();
    await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
    await shown('Remédio A');
  });
});

test('uso ao acaso: abrir, fechar, perder a rede e mudar, em qualquer ordem, termina igual ao que a pessoa fez', async () => {
  const seed = Date.now() % 100_000;
  let state = seed;
  const random = (limit: number) => {
    state = (state * 48271) % 2147483647;
    return state % limit;
  };
  for (let round = 0; round < 12; round += 1) {
    uid = newUid();
    phone = new Phone(uid);
    const expected = new Map<string, { name: string; schedules: number }>();
    const steps: string[] = [];
    await phone.open({ online: random(2) === 0 });
    for (let step = 0; step < 15; step += 1) {
      const ids = [...expected.keys()];
      const id = ids[random(Math.max(ids.length, 1))];
      const known = id === undefined ? undefined : expected.get(id);
      const action = random(7);
      const name = `Remédio ${round}.${step}`;
      steps.push(`${action}${known ? '' : 'n'}`);
      if (action === 0) await phone.open({ online: random(2) === 0 });
      else if (action === 1) await phone.enter({ online: random(2) === 0 });
      else if (action === 2) await phone.flipNetwork();
      else if (action === 3 || id === undefined || known === undefined) {
        expected.set(await phone.app.medications.addMedication(uid, text(name), SCHEDULE), { name, schedules: 1 });
      } else if (action === 4) {
        await phone.app.medications.changeMedication(uid, id, { schedules: [SCHEDULE] });
        known.schedules += 1;
      } else {
        await phone.app.medications.changeMedication(uid, id, { text: text(name) });
        known.name = name;
      }
      if (random(3) === 0) await new Promise((resolve) => setTimeout(resolve, random(15)));
    }
    await phone.open({ online: true });
    await phone.show();
    await allSent();
    const { names, schedules } = await onServer();
    const context = `semente ${seed}, rodada ${round}, passos ${steps.join(' ')}`;
    expect([context, names]).toEqual([context, [...expected.values()].map((item) => item.name).sort()]);
    for (const [id, item] of expected) {
      expect([context, schedules.filter(({ medicationId }) => medicationId === id).length]).toEqual([context, item.schedules]);
    }
    expect([context, phone.refusals]).toEqual([context, []]);
    await phone.close();
  }
}, 60_000);

test('outra conta no mesmo aparelho não vê nem envia o que é desta', async () => {
  await phone.open({ online: false });
  await phone.app.medications.addMedication(uid, text('Remédio A'), SCHEDULE);
  const other = new Phone(`${uid}-2`);
  await phone.close();
  await other.open({ online: true });
  await other.show();
  await waitFor(() => other.list?.isConfirmed, 'resposta do servidor');
  expect(other.names()).toEqual([]);
  expect(unsentKeys()).toHaveLength(1);
  expect(await other.app.unsentRepo.findUnsent(other.uid)).toBeNull();
  await other.close();
});
