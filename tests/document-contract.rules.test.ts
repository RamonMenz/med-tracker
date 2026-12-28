import { readFileSync } from 'node:fs';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, setLogLevel } from 'firebase/firestore';

import { doseDocPath, medicationDocPath, scheduleDocPath, userDocPath } from '@/lib/firestore-paths';

import { documentCases, MEDICATION_ID, type DocumentCase } from '../test-utils/document-cases';

let environment: RulesTestEnvironment;

beforeAll(async () => {
  // Cada recusa esperada viraria um aviso no terminal.
  setLogLevel('silent');
  environment = await initializeTestEnvironment({
    projectId: 'demo-med-tracker',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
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
  // Uma conta por caso: nenhum documento de um caso existe no outro.
  it.each(cases.map((documentCase, index) => [
    `${documentCase.isAccepted ? 'aceita' : 'recusa'} ${documentCase.kind}: ${documentCase.name}`,
    documentCase,
    `conta-${index}`,
  ] as const))('%s', async (_name, documentCase, uid) => {
    await environment.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), medicationDocPath(uid, MEDICATION_ID)), { status: 'active' }),
    );
    const firestore = environment
      .authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com', identities: {} } })
      .firestore();
    const [path, data] = toWrite(uid, documentCase);
    const write = setDoc(doc(firestore, path), data);
    await (documentCase.isAccepted ? assertSucceeds(write) : assertFails(write));
  });
});
