import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { type FirebaseApp, initializeApp } from 'firebase/app';
import { collection, doc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { connectFirestoreEmulator, getFirestore, setLogLevel } from 'firebase/firestore/lite';

import { settleAnsweredWrites } from '@/features/offline/unsent-writes';
import {
  doseDocPath, dosesCollectionPath, medicationDocPath, medicationsCollectionPath, scheduleDocPath, schedulesCollectionPath,
} from '@/lib/firestore-paths';

import { validDose, validMedication as medicationInput, validSchedule } from '../test-utils/document-cases';
import { newUid, signedInAs, startEnvironment } from './support/environment';

// A exclusão de verdade, contra as rules de verdade.
const mockAuth: { app: FirebaseApp | null } = { app: null };
jest.mock('@/services/firebase', () => ({ auth: mockAuth }));
jest.mock('@/features/offline/unsent-writes', () => ({ settleAnsweredWrites: jest.fn(async () => undefined) }));

const { canMarkForDeletion, countDoses, eraseMarkedMedication, markForDeletion } = jest.requireActual<
  typeof import('@/features/medications/medication-deletion.repo')
>('@/features/medications/medication-deletion.repo');

const validMedication = { ...medicationInput, createdAt: new Date(0), updatedAt: new Date(0) };
const realFetch = globalThis.fetch;
let environment: RulesTestEnvironment;
let uid: string;

beforeAll(async () => {
  // As falhas são de propósito.
  setLogLevel('silent');
  environment = await startEnvironment();
});
afterAll(() => environment.cleanup());
afterEach(() => {
  globalThis.fetch = realFetch;
  jest.mocked(settleAnsweredWrites).mockReset().mockResolvedValue(undefined);
});

/** Conta com os remédios A e B, cada um com duas agendas; o B tem uma dose. */
async function createAccount(dosesOfA: number): Promise<void> {
  uid = newUid();
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    const first = writeBatch(firestore);
    for (const medicationId of ['A', 'B']) {
      first.set(doc(firestore, medicationDocPath(uid, medicationId)), validMedication);
      for (const version of [1, 2]) first.set(doc(firestore, scheduleDocPath(uid, `${medicationId}${version}`)), { ...validSchedule, medicationId });
    }
    first.set(doc(firestore, doseDocPath(uid, 'doseB')), { ...validDose(new Date()), medicationId: 'B' });
    const batches = [first];
    for (let start = 0; start < dosesOfA; start += 500) {
      const batch = writeBatch(firestore);
      for (let index = start; index < Math.min(start + 500, dosesOfA); index += 1) {
        batch.set(doc(firestore, doseDocPath(uid, `dose${index}`)), { ...validDose(new Date()), medicationId: 'A' });
      }
      batches.push(batch);
    }
    await Promise.all(batches.map((batch) => batch.commit()));
  });
  mockAuth.app = initializeApp({ projectId: 'demo-med-tracker' }, uid);
  connectFirestoreEmulator(getFirestore(mockAuth.app), '127.0.0.1', 8080, {
    mockUserToken: { sub: uid, firebase: { sign_in_provider: 'google.com', identities: {} } },
  });
}

/** Quantas doses, agendas e remédios cada um tem, e a situação do A, sem passar pelas rules. */
async function onServer() {
  const found = { A: [0, 0, 0], B: [0, 0, 0], status: null as string | null };
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    const paths = [dosesCollectionPath, schedulesCollectionPath, medicationsCollectionPath];
    for (const [index, path] of paths.entries()) {
      for (const document of (await getDocs(collection(firestore, path(uid)))).docs) {
        const owner = (document.get('medicationId') ?? document.id) as 'A' | 'B';
        found[owner][index] = (found[owner][index] ?? 0) + 1;
        if (path === medicationsCollectionPath && owner === 'A') found.status = document.get('status') as string;
      }
    }
  });
  return found;
}
const B = [1, 2, 1];

async function deleteA(): Promise<void> {
  if (await canMarkForDeletion(uid, 'A')) await markForDeletion(uid, 'A');
  await eraseMarkedMedication(uid, 'A');
}

test('conta e apaga tudo do remédio, inclusive mais registros do que cabem num lote, e nada de outro', async () => {
  await createAccount(501);
  expect([await countDoses(uid, 'A'), await countDoses(uid, 'B'), await countDoses(uid, 'C')]).toEqual([501, 1, 0]);
  await deleteA();
  expect(await onServer()).toEqual({ A: [0, 0, 0], B, status: null });
});

test('com qualquer pedido falhando, ou nada foi apagado ou a marca ficou, e continuar termina', async () => {
  const seen = new Set<string>();
  for (let failing = 1; ; failing += 1) {
    // Metade das vezes o pedido nem sai; na outra, chega ao servidor, e a resposta se perde.
    for (const isLost of [false, true]) {
      await createAccount(2);
      let requests = 0;
      globalThis.fetch = async (...args) => {
        requests += 1;
        if (requests !== failing) return realFetch(...args);
        if (isLost) await realFetch(...args);
        throw new TypeError('sem rede');
      };
      const hasFailed = await deleteA().then(() => false, () => true);
      globalThis.fetch = realFetch;
      if (requests < failing) {
        expect(hasFailed).toBe(false);
        // Duas leituras, a marca, duas listas com apagar e conferir, e o remédio.
        expect(failing - 1).toBe(10);
        expect([...seen].sort()).toEqual(['active', 'deleting', 'null']);
        return;
      }
      expect(hasFailed).toBe(true);
      const { A, B: neighbor, status } = await onServer();
      seen.add(String(status));
      expect(neighbor).toEqual(B);
      if (status === 'active') expect(A).toEqual([2, 2, 1]);
      if (status === null) expect(A).toEqual([0, 0, 0]);

      // O app aberto de novo: com a marca, continua sozinho; sem ela, só se a pessoa pedir outra vez.
      if (status === 'deleting') await eraseMarkedMedication(uid, 'A');
      if (status === 'active') await deleteA();
      expect(await onServer()).toEqual({ A: [0, 0, 0], B, status: null });
    }
  }
});

test('dois aparelhos continuando ao mesmo tempo não se atrapalham', async () => {
  await createAccount(501);
  await markForDeletion(uid, 'A');
  await Promise.all([eraseMarkedMedication(uid, 'A'), eraseMarkedMedication(uid, 'A')]);
  expect(await onServer()).toEqual({ A: [0, 0, 0], B, status: null });
});

test('espera o que este aparelho tinha a enviar; se não subir, nada é marcado', async () => {
  await createAccount(1);
  const order: string[] = [];
  jest.mocked(settleAnsweredWrites).mockImplementation(async () => void order.push('enviado'));
  await canMarkForDeletion(uid, 'A').then((canMark) => order.push(String(canMark)));
  expect(order).toEqual(['enviado', 'true']);
  // Um cadastro que só chegou ao servidor durante a espera também vale.
  jest.mocked(settleAnsweredWrites).mockImplementation(() =>
    environment.withSecurityRulesDisabled(async (context) => void (await setDoc(doc(context.firestore(), medicationDocPath(uid, 'B')), validMedication))),
  );
  await eraseMarkedMedication(uid, 'B');
  expect(await canMarkForDeletion(uid, 'B')).toBe(true);
  jest.mocked(settleAnsweredWrites).mockRejectedValue(new Error('sem resposta'));
  await expect(canMarkForDeletion(uid, 'A')).rejects.toThrow('sem resposta');
  expect(await onServer()).toMatchObject({ A: [1, 2, 1], status: 'active' });
});

test('já apagado ou sendo apagado: não há o que marcar', async () => {
  await createAccount(0);
  await markForDeletion(uid, 'A');
  expect(await canMarkForDeletion(uid, 'A')).toBe(false);
  await eraseMarkedMedication(uid, 'A');
  expect(await canMarkForDeletion(uid, 'A')).toBe(false);
});

test('dose, agenda ou mudança atrasada de outro aparelho é recusada, durante e depois', async () => {
  await createAccount(1);
  const other = signedInAs(environment, uid);
  const now = serverTimestamp();
  const lateWrites = () => [
    setDoc(doc(other, doseDocPath(uid, 'atrasada')), {
      ...validDose(new Date()), medicationId: 'A', slotTime: null, scheduledFor: null, status: 'taken', takenAt: new Date(), createdAt: now, updatedAt: now,
    }),
    setDoc(doc(other, scheduleDocPath(uid, 'atrasada')), { ...validSchedule, medicationId: 'A', createdAt: now }),
    setDoc(doc(other, medicationDocPath(uid, 'A')), { name: 'Atrasado', note: null, status: 'active', updatedAt: now }, { merge: true }),
  ];
  // Antes da marca, as mesmas gravações entram: a recusa vem dela.
  await Promise.all(lateWrites());
  await updateDoc(doc(other, medicationDocPath(uid, 'A')), { name: 'Atrasado', updatedAt: now });
  await deleteDocuments();

  await markForDeletion(uid, 'A');
  const refused = async () => (await Promise.allSettled(lateWrites())).map(({ status }) => status);
  expect(await refused()).toEqual(['rejected', 'rejected', 'rejected']);
  await eraseMarkedMedication(uid, 'A');
  expect(await refused()).toEqual(['rejected', 'rejected', 'rejected']);
  expect(await onServer()).toEqual({ A: [0, 0, 0], B, status: null });
});

/** Tira as gravações atrasadas que entraram, para poderem ser criadas de novo. */
const deleteDocuments = () =>
  environment.withSecurityRulesDisabled(async (context) => {
    const batch = writeBatch(context.firestore());
    batch.delete(doc(context.firestore(), doseDocPath(uid, 'atrasada')));
    batch.delete(doc(context.firestore(), scheduleDocPath(uid, 'atrasada')));
    await batch.commit();
  });
