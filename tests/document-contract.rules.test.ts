import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';

import { doseDocPath, medicationDocPath, scheduleDocPath, userDocPath } from '@/lib/firestore-paths';

import { documentCases, MEDICATION_ID, type DocumentCase } from '../test-utils/document-cases';
import { newUid, signedInAs, startEnvironment } from './support/environment';

let environment: RulesTestEnvironment;

beforeAll(async () => {
  environment = await startEnvironment();
});

afterAll(() => environment.cleanup());

/** Caminho e documento completo, com as datas do servidor. */
function toWrite(uid: string, { kind, data }: DocumentCase): [string, Record<string, unknown>] {
  const createdAt = serverTimestamp();
  const updatedAt = serverTimestamp();
  if (kind === 'medication') return [medicationDocPath(uid, 'novo'), { ...data, createdAt, updatedAt }];
  if (kind === 'schedule') return [scheduleDocPath(uid, 'versao1'), { ...data, createdAt }];
  if (kind === 'consent') {
    return [userDocPath(uid), { createdAt, updatedAt, privacyConsent: { ...data, acceptedAt: serverTimestamp() } }];
  }
  const { id, ...dose } = data;
  return [doseDocPath(uid, String(id)), { ...dose, createdAt, updatedAt }];
}

const cases = documentCases(new Date());

describe('as rules aceitam e recusam os mesmos casos que os schemas', () => {
  it.each(cases.map((documentCase) => [
    `${documentCase.isAccepted ? 'aceita' : 'recusa'} ${documentCase.kind}: ${documentCase.name}`,
    documentCase,
  ] as const))('%s', async (_name, documentCase) => {
    const uid = newUid();
    await environment.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), medicationDocPath(uid, MEDICATION_ID)), { status: 'active' }),
    );
    const firestore = signedInAs(environment, uid);
    const [path, data] = toWrite(uid, documentCase);
    const write = setDoc(doc(firestore, path), data);
    await (documentCase.isAccepted ? assertSucceeds(write) : assertFails(write));
  });
});
