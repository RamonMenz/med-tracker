import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  deleteDoc, disableNetwork, doc, enableNetwork, serverTimestamp, setDoc, waitForPendingWrites,
} from 'firebase/firestore';

import { doseDocPath, medicationDocPath, scheduleDocPath } from '@/lib/firestore-paths';

import { validMedication, validSchedule } from '../test-utils/document-cases';
import { newUid, signedInAs, startEnvironment } from './support/environment';

// O repositório de verdade, com a fila de verdade do SDK.
let mockFirestore: unknown;
jest.mock('@/services/firebase', () => ({ currentFirestore: () => mockFirestore }));

const { findUnsent } = jest.requireActual<typeof import('@/features/auth/unsent.repo')>('@/features/auth/unsent.repo');

let environment: RulesTestEnvironment;
let firestore: ReturnType<typeof signedInAs>;
let uid: string;

beforeAll(async () => {
  environment = await startEnvironment();
});

afterAll(() => environment.cleanup());

beforeEach(() => {
  uid = newUid();
  firestore = signedInAs(environment, uid);
  mockFirestore = firestore;
});

test('diz o que falta enviar, por tipo, e nada depois que o servidor confirma', async () => {
  expect(await findUnsent(uid)).toBeNull();

  await disableNetwork(firestore);
  expect(await findUnsent(uid)).toBeNull();

  const createdAt = serverTimestamp();
  void setDoc(doc(firestore, medicationDocPath(uid, 'med1')), { ...validMedication, createdAt, updatedAt: createdAt });
  expect(await findUnsent(uid)).toEqual(['remédios']);
  void setDoc(doc(firestore, scheduleDocPath(uid, 'agenda1')), { ...validSchedule, createdAt });
  expect(await findUnsent(uid)).toEqual(['remédios', 'horários']);

  await enableNetwork(firestore);
  await waitForPendingWrites(firestore);
  expect(await findUnsent(uid)).toBeNull();
});

test('um registro apagado sem internet também conta, mesmo sem dar para dizer qual', async () => {
  await disableNetwork(firestore);
  // Ao encerrar o teste, a fila é descartada.
  deleteDoc(doc(firestore, doseDocPath(uid, 'dose1'))).catch(() => undefined);
  expect(await findUnsent(uid)).toEqual([]);
});
