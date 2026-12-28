import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { assertFails } from '@firebase/rules-unit-testing';
import { type FirebaseApp, initializeApp } from 'firebase/app';
import { deleteUser, getIdTokenResult, type User } from 'firebase/auth';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { connectFirestoreEmulator, getFirestore, setLogLevel } from 'firebase/firestore/lite';

import type { DeletionStep } from '@/features/account-deletion/deletion-steps';
import {
  accountDeletionDocPath, doseDocPath, dosesCollectionPath, medicationDocPath, medicationsCollectionPath, scheduleDocPath,
  schedulesCollectionPath, userDocPath,
} from '@/lib/firestore-paths';

import { MEDICATION_ID, validDose, validMedication, validSchedule } from '../test-utils/document-cases';
import { newUid, signedInAs, startEnvironment } from './support/environment';

// A exclusão de verdade, contra as rules de verdade. Só a conta de acesso e a cópia do aparelho são de mentira.
const mockAuth: { app: FirebaseApp | null } = { app: null };
jest.mock('@/services/firebase', () => ({ auth: mockAuth }));
jest.mock('@/features/auth/eraseLocalAccountData', () => ({ eraseLocalAccountData: jest.fn(async () => undefined) }));
jest.mock('firebase/auth', () => ({ deleteUser: jest.fn(async () => undefined), getIdTokenResult: jest.fn() }));

const { deleteAccount } = jest.requireActual<typeof import('@/features/account-deletion/deleteAccount')>(
  '@/features/account-deletion/deleteAccount',
);

const realFetch = globalThis.fetch;
let environment: RulesTestEnvironment;
let uid: string;
let erased: DeletionStep[];

beforeAll(async () => {
  // As falhas são de propósito.
  setLogLevel('silent');
  environment = await startEnvironment();
});

afterAll(() => environment.cleanup());

beforeEach(() => {
  jest.mocked(deleteUser).mockClear();
  const now = new Date().toISOString();
  jest.mocked(getIdTokenResult).mockResolvedValue({ issuedAtTime: now, authTime: now } as never);
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Conta com dados em todas as coleções. */
async function createAccount(doses: number): Promise<string> {
  uid = newUid();
  erased = [];
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    const batches = [writeBatch(firestore)];
    batches[0]?.set(doc(firestore, userDocPath(uid)), { createdAt: new Date() });
    batches[0]?.set(doc(firestore, medicationDocPath(uid, MEDICATION_ID)), validMedication);
    batches[0]?.set(doc(firestore, scheduleDocPath(uid, 'versao1')), validSchedule);
    for (let first = 0; first < doses; first += 500) {
      const batch = writeBatch(firestore);
      for (let index = first; index < Math.min(first + 500, doses); index += 1) {
        batch.set(doc(firestore, doseDocPath(uid, `dose${index}`)), validDose(new Date()));
      }
      batches.push(batch);
    }
    await Promise.all(batches.map((batch) => batch.commit()));
  });
  mockAuth.app = initializeApp({ projectId: 'demo-med-tracker' }, uid);
  connectFirestoreEmulator(getFirestore(mockAuth.app), '127.0.0.1', 8080, {
    mockUserToken: { sub: uid, firebase: { sign_in_provider: 'google.com', identities: {} } },
  });
  return uid;
}

const run = () =>
  deleteAccount({ uid } as User, {
    onMarked: async () => undefined,
    onErased: async (step) => {
      erased.push(step);
    },
  });

/** O que o banco ainda tem, lido sem passar pelas rules. */
async function remaining(account = uid): Promise<string[]> {
  const found: string[] = [];
  await environment.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore();
    const paths = [dosesCollectionPath, schedulesCollectionPath, medicationsCollectionPath].map((path) => path(account));
    for (const path of paths) {
      if (!(await getDocs(query(collection(firestore, path), limit(1)))).empty) found.push(path.split('/')[2] ?? path);
    }
    for (const path of [userDocPath(account), accountDeletionDocPath(account)]) {
      if ((await firestore.doc(path).get()).exists) found.push(path.split('/')[0] ?? path);
    }
  });
  return found;
}

test('apaga tudo, inclusive mais registros do que cabem num lote, e não toca em outra conta', async () => {
  const neighbor = await createAccount(1);
  await createAccount(501);
  await run();

  expect(await remaining()).toEqual(['accountDeletions']);
  expect(erased).toEqual(['doses', 'horários', 'remédios', 'perfil']);
  expect(deleteUser).toHaveBeenCalledTimes(1);
  expect(await remaining(neighbor)).toEqual(['doses', 'schedules', 'medications', 'users']);
});

test('com qualquer pedido falhando, só diz que apagou o que apagou, não exclui a conta, e a nova tentativa termina', async () => {
  const collectionOf: Record<DeletionStep, string> = {
    doses: 'doses', horários: 'schedules', remédios: 'medications', perfil: 'users',
  };
  let failures = 0;
  for (let failing = 1; ; failing += 1) {
    await createAccount(2);
    let requests = 0;
    // Metade das vezes o pedido nem sai; na outra, chega ao servidor, e a resposta se perde.
    for (const isLost of [false, true]) {
      if (isLost) await createAccount(2);
      requests = 0;
      globalThis.fetch = async (...args) => {
        requests += 1;
        if (requests !== failing) return realFetch(...args);
        if (isLost) await realFetch(...args);
        throw new TypeError('sem rede');
      };
      const result = await run().then(() => 'terminou', () => 'falhou');
      globalThis.fetch = realFetch;
      if (requests < failing) {
        // Todos os pedidos já falharam uma vez: marcador, três listas com apagar e conferir, e perfil.
        expect(failures).toBe(2 * 11);
        return;
      }
      failures += 1;
      expect(result).toBe('falhou');
      expect(deleteUser).not.toHaveBeenCalled();
      const left = await remaining();
      expect(erased.filter((step) => left.includes(collectionOf[step]))).toEqual([]);

      await run();
      expect(await remaining()).toEqual(['accountDeletions']);
      expect(deleteUser).toHaveBeenCalledTimes(1);
      jest.mocked(deleteUser).mockClear();
    }
  }
});

test('sem a confirmação de identidade, nada é marcado nem apagado', async () => {
  await createAccount(1);
  jest.mocked(getIdTokenResult).mockResolvedValue({
    issuedAtTime: new Date().toISOString(),
    authTime: new Date(Date.now() - 5 * 60_000).toISOString(),
  } as never);
  await expect(run()).rejects.toMatchObject({ code: 'auth/requires-recent-login' });
  expect(await remaining()).toEqual(['doses', 'schedules', 'medications', 'users']);
});

test('depois da exclusão, o registro que esperava em outro aparelho é recusado (B-17)', async () => {
  await createAccount(1);
  await run();
  const createdAt = serverTimestamp();
  const late = { ...validMedication, createdAt, updatedAt: createdAt };
  await assertFails(setDoc(doc(signedInAs(environment, uid), medicationDocPath(uid, 'atrasado')), late));
  expect(await remaining()).toEqual(['accountDeletions']);
});
