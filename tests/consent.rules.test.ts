import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';

import { accountDeletionDocPath, userDocPath } from '@/lib/firestore-paths';
import { PRIVACY_POLICY_VERSION } from '@/lib/legal';

import { newUid, signedInAs, startEnvironment } from './support/environment';

// O repositório de verdade, contra as rules de verdade.
let mockFirestore: unknown;
jest.mock('@/services/firebase', () => ({
  get firestore() {
    return mockFirestore;
  },
}));

const { readAcceptedVersion, saveAcceptedVersion } =
  jest.requireActual<typeof import('@/features/privacy/consent.repo')>('@/features/privacy/consent.repo');

let environment: RulesTestEnvironment;
let uid: string;

beforeAll(async () => {
  environment = await startEnvironment();
});

afterAll(() => environment.cleanup());

beforeEach(() => {
  uid = newUid();
  mockFirestore = signedInAs(environment, uid);
});

const profile = async () => (await getDoc(doc(signedInAs(environment, uid), userDocPath(uid)))).data() ?? {};

test('o primeiro aceite cria o perfil, com a versão e a hora do servidor', async () => {
  expect(await readAcceptedVersion(uid)).toBeNull();
  await saveAcceptedVersion(uid, PRIVACY_POLICY_VERSION);
  expect(await readAcceptedVersion(uid)).toBe(PRIVACY_POLICY_VERSION);

  const { createdAt, updatedAt, privacyConsent, ...others } = await profile();
  expect(others).toEqual({});
  expect(privacyConsent).toEqual({ version: PRIVACY_POLICY_VERSION, acceptedAt: createdAt });
  expect(updatedAt).toEqual(createdAt);
  expect(Math.abs((createdAt as Timestamp).toMillis() - Date.now())).toBeLessThan(60_000);
});

test('uma versão nova troca o aceite e preserva a criação do perfil', async () => {
  await saveAcceptedVersion(uid, '2020-01-01');
  const before = await profile();
  await saveAcceptedVersion(uid, PRIVACY_POLICY_VERSION);
  const after = await profile();
  expect(after.createdAt).toEqual(before.createdAt);
  expect(after.privacyConsent.version).toBe(PRIVACY_POLICY_VERSION);
  expect(after.privacyConsent.acceptedAt).not.toEqual(before.privacyConsent.acceptedAt);
});

test('repetir o aceite não muda a data original', async () => {
  await saveAcceptedVersion(uid, PRIVACY_POLICY_VERSION);
  const before = await profile();
  await saveAcceptedVersion(uid, PRIVACY_POLICY_VERSION);
  expect(await profile()).toEqual(before);
});

test('conta em exclusão: o servidor recusa o aceite', async () => {
  await environment.withSecurityRulesDisabled((context) =>
    setDoc(doc(context.firestore(), accountDeletionDocPath(uid)), { startedAt: serverTimestamp() }),
  );
  await expect(saveAcceptedVersion(uid, PRIVACY_POLICY_VERSION)).rejects.toMatchObject({ code: 'permission-denied' });
});
