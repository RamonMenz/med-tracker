import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { doseIdFor } from '@/domain/dose-id';
import {
  accountDeletionDocPath,
  doseDocPath,
  dosesCollectionPath,
  medicationDocPath,
  medicationsCollectionPath,
  scheduleDocPath,
  schedulesCollectionPath,
  userDocPath,
} from '@/lib/firestore-paths';

import { AS_NEEDED, MEDICATION_ID, validDose, validMedication, validSchedule } from '../test-utils/document-cases';
import { newUid, signedInAs, startEnvironment } from './support/environment';

// Quem pode fazer o quê, e o que pode mudar. O formato dos campos fica em `document-contract.rules.test.ts`.
// Os códigos RP e RN são os de specs/001-mvp/data-model.md, seção 8.

type Firestore = ReturnType<typeof signedInAs>;
type Fields = Record<string, unknown>;

const NOW = new Date();
const PAST = Timestamp.fromDate(new Date('2026-01-15T10:00:00Z'));
const dose = validDose(NOW);
const DOSE_ID = doseIdFor(dose.medicationId, dose.day, dose.slotTime);
const AS_NEEDED_ID = 'se-necessario';
const CONSENT = { version: '1', acceptedAt: PAST };

const createdNow = () => ({ createdAt: serverTimestamp() });
const updatedNow = () => ({ updatedAt: serverTimestamp() });
const stampedNow = () => ({ ...createdNow(), ...updatedNow() });
const STAMPED_BEFORE = { createdAt: PAST, updatedAt: PAST };

let environment: RulesTestEnvironment;
let uid: string;
let owner: Firestore;

beforeAll(async () => {
  environment = await startEnvironment();
});
afterAll(() => environment.cleanup());

const seed = (documents: Record<string, Fields>) =>
  environment.withSecurityRulesDisabled(async (context) => {
    for (const [path, data] of Object.entries(documents)) await setDoc(doc(context.firestore(), path), data);
  });

beforeEach(async () => {
  uid = newUid();
  owner = signedInAs(environment, uid);
  await seed({
    [userDocPath(uid)]: { ...STAMPED_BEFORE, privacyConsent: CONSENT },
    [medicationDocPath(uid, MEDICATION_ID)]: { ...validMedication, ...STAMPED_BEFORE },
    [scheduleDocPath(uid, 'versao1')]: { ...validSchedule, createdAt: PAST },
    [doseDocPath(uid, DOSE_ID)]: { ...dose, ...STAMPED_BEFORE },
    [doseDocPath(uid, AS_NEEDED_ID)]: { ...dose, ...AS_NEEDED, ...STAMPED_BEFORE },
  });
});

const set = (path: string, data: Fields, firestore = owner) => setDoc(doc(firestore, path), data);
const update = (path: string, data: Fields, firestore = owner) => updateDoc(doc(firestore, path), data);
const remove = (path: string, firestore = owner) => deleteDoc(doc(firestore, path));
const startDeletion = () => seed({ [accountDeletionDocPath(uid)]: {} });

/** Escritas que o app faz, todas válidas para o dono. */
const creations = (firestore = owner): Record<string, () => Promise<void>> => ({
  remédio: () => set(medicationDocPath(uid, 'novo'), { ...validMedication, ...stampedNow() }, firestore),
  agenda: () => set(scheduleDocPath(uid, 'versao2'), { ...validSchedule, ...createdNow() }, firestore),
  dose: () =>
    set(
      doseDocPath(uid, doseIdFor(MEDICATION_ID, dose.day, '20:00')),
      { ...dose, slotTime: '20:00', ...stampedNow() },
      firestore,
    ),
});
const changes = (firestore = owner): Record<string, () => Promise<void>> => ({
  perfil: () => update(userDocPath(uid), updatedNow(), firestore),
  remédio: () => update(medicationDocPath(uid, MEDICATION_ID), { name: 'Remédio B', ...updatedNow() }, firestore),
  dose: () => update(doseDocPath(uid, DOSE_ID), { note: 'com água', ...updatedNow() }, firestore),
});
const removals = (firestore = owner): Record<string, () => Promise<void>> => ({
  dose: () => remove(doseDocPath(uid, DOSE_ID), firestore),
  agenda: () => remove(scheduleDocPath(uid, 'versao1'), firestore),
  remédio: () => remove(medicationDocPath(uid, MEDICATION_ID), firestore),
  perfil: () => remove(userDocPath(uid), firestore),
});
const readings = (firestore = owner): Record<string, () => Promise<unknown>> => ({
  'o perfil': () => getDoc(doc(firestore, userDocPath(uid))),
  'um remédio': () => getDoc(doc(firestore, medicationDocPath(uid, MEDICATION_ID))),
  'uma agenda': () => getDoc(doc(firestore, scheduleDocPath(uid, 'versao1'))),
  'uma dose': () => getDoc(doc(firestore, doseDocPath(uid, DOSE_ID))),
  'o marcador de exclusão': () => getDoc(doc(firestore, accountDeletionDocPath(uid))),
  'a lista de remédios': () => getDocs(collection(firestore, medicationsCollectionPath(uid))),
  'a lista de agendas': () => getDocs(collection(firestore, schedulesCollectionPath(uid))),
  'as doses de um remédio': () =>
    getDocs(
      query(
        collection(firestore, dosesCollectionPath(uid)),
        where('medicationId', '==', MEDICATION_ID),
        orderBy('day', 'desc'),
      ),
    ),
});
const everything = (firestore: Firestore) => [
  ...Object.entries(readings(firestore)).map(([name, run]) => [`ler ${name}`, run] as const),
  ...Object.entries(creations(firestore)).map(([name, run]) => [`criar ${name}`, run] as const),
  ...Object.entries(changes(firestore)).map(([name, run]) => [`mudar ${name}`, run] as const),
  ...Object.entries(removals(firestore)).map(([name, run]) => [`apagar ${name}`, run] as const),
  ['marcar a exclusão', () => set(accountDeletionDocPath(uid), {}, firestore)] as const,
];

/** Nome de cada operação que não teve o resultado esperado: uma falha diz qual foi. */
async function unexpected(
  operations: Iterable<readonly [string, () => Promise<unknown>]>,
  expectation: (operation: Promise<unknown>) => Promise<unknown>,
) {
  const names: string[] = [];
  for (const [name, run] of operations) await expectation(run()).catch(() => names.push(name));
  return names;
}

describe('o dono', () => {
  it('lê, cria, muda e apaga os próprios dados (RP-03, RP-06)', async () => {
    expect(await unexpected(everything(owner), assertSucceeds)).toEqual([]);
  });

  it('cria o remédio e a primeira agenda no mesmo lote (RP-01)', async () => {
    const batch = writeBatch(owner);
    batch.set(doc(owner, scheduleDocPath(uid, 'nova')), { ...validSchedule, medicationId: 'novo', ...createdNow() });
    batch.set(doc(owner, medicationDocPath(uid, 'novo')), { ...validMedication, ...stampedNow() });
    await assertSucceeds(batch.commit());
  });

  it('corrige uma dose: situação, hora e observação (RP-04)', async () => {
    const path = doseDocPath(uid, DOSE_ID);
    await assertSucceeds(update(path, { status: 'skipped', takenAt: null, ...updatedNow() }));
    await assertSucceeds(update(path, { status: 'taken', takenAt: PAST, note: 'com água', ...updatedNow() }));
  });

  it('muda o dia de uma dose se necessário (RP-05)', async () => {
    const change = { day: '2026-12-27', takenAt: PAST, ...updatedNow() };
    await assertSucceeds(update(doseDocPath(uid, AS_NEEDED_ID), change));
  });

  it('apaga tudo depois de marcar a exclusão da conta, e pode marcar de novo (RP-06)', async () => {
    await startDeletion();
    await assertSucceeds(set(accountDeletionDocPath(uid), {}));
    expect(await unexpected(Object.entries(removals()), assertSucceeds)).toEqual([]);
  });

  it('cria o perfil com e sem aceite, e aceita uma versão nova (RP-07)', async () => {
    const accepted = (version: string) => ({ privacyConsent: { version, acceptedAt: serverTimestamp() } });
    await remove(userDocPath(uid));
    await assertSucceeds(set(userDocPath(uid), stampedNow()));
    await assertSucceeds(update(userDocPath(uid), { ...accepted('1'), ...updatedNow() }));
    await assertSucceeds(update(userDocPath(uid), { ...accepted('2'), ...updatedNow() }));
    await remove(userDocPath(uid));
    await assertSucceeds(set(userDocPath(uid), { ...accepted('1'), ...stampedNow() }));
  });

  it('marca um remédio para apagar', async () => {
    await assertSucceeds(update(medicationDocPath(uid, MEDICATION_ID), { status: 'deleting', ...updatedNow() }));
  });
});

describe('quem não é o dono', () => {
  it.each([
    ['outra conta (RN-01)', () => signedInAs(environment, `outra-${uid}`)],
    ['alguém sem login (RN-02)', () => environment.unauthenticatedContext().firestore()],
    ['a mesma conta por outro provedor (RN-02)', () => signedInAs(environment, uid, 'password')],
  ])('%s não lê nem grava nada', async (_name, connect) => {
    const stranger = connect();
    expect(await unexpected(everything(stranger), assertFails)).toEqual([]);
    await remove(userDocPath(uid));
    await assertFails(set(userDocPath(uid), stampedNow(), stranger));
  });

  it('ninguém lista contas nem exclusões (RN-03)', async () => {
    await assertFails(getDocs(collection(owner, 'users')));
    await assertFails(getDocs(collection(owner, 'accountDeletions')));
  });

  it('ninguém usa um caminho fora do modelo', async () => {
    for (const path of ['outros/x', `${userDocPath(uid)}/outros/x`]) {
      await assertFails(getDoc(doc(owner, path)));
      await assertFails(set(path, stampedNow()));
    }
  });
});

describe('datas do servidor (RN-05)', () => {
  it('uma data escolhida pelo aparelho é recusada ao criar', async () => {
    await remove(userDocPath(uid));
    const documents: [string, Fields][] = [
      [userDocPath(uid), {}],
      [medicationDocPath(uid, 'novo'), validMedication],
      [doseDocPath(uid, doseIdFor(MEDICATION_ID, dose.day, '20:00')), { ...dose, slotTime: '20:00' }],
    ];
    const attempts = documents.flatMap(([path, data]) => [
      [`${path}, criação`, () => set(path, { ...data, ...updatedNow(), createdAt: PAST })] as const,
      [`${path}, mudança`, () => set(path, { ...data, ...createdNow(), updatedAt: PAST })] as const,
    ]);
    expect(await unexpected(attempts, assertFails)).toEqual([]);
    await assertFails(set(scheduleDocPath(uid, 'versao2'), { ...validSchedule, createdAt: PAST }));
  });

  it('ao mudar, a data da criação fica e a da mudança é a do servidor', async () => {
    const paths = [userDocPath(uid), medicationDocPath(uid, MEDICATION_ID), doseDocPath(uid, DOSE_ID)];
    const attempts = paths.flatMap((path) => [
      [`${path}, criação`, () => update(path, stampedNow())] as const,
      [`${path}, mudança`, () => update(path, { updatedAt: Timestamp.fromDate(NOW) })] as const,
    ]);
    expect(await unexpected(attempts, assertFails)).toEqual([]);
  });

  it('o aceite leva a hora do servidor, ao criar e ao mudar', async () => {
    const chosen = { privacyConsent: { version: '2', acceptedAt: PAST } };
    await assertFails(update(userDocPath(uid), { ...chosen, ...updatedNow() }));
    await remove(userDocPath(uid));
    await assertFails(set(userDocPath(uid), { ...chosen, ...stampedNow() }));
  });
});

describe('perfil', () => {
  it('não guarda nome, e-mail nem outro campo (RN-04)', async () => {
    await assertFails(update(userDocPath(uid), { displayName: 'Pessoa', ...updatedNow() }));
    await remove(userDocPath(uid));
    await assertFails(set(userDocPath(uid), { displayName: 'Pessoa', ...stampedNow() }));
  });

  it('recusa um aceite que não é aceite', async () => {
    await assertFails(update(userDocPath(uid), { privacyConsent: true, ...updatedNow() }));
  });
});

describe('remédio', () => {
  const path = () => medicationDocPath(uid, MEDICATION_ID);

  it('ao mudar, o formato continua valendo (RN-04, RN-19)', async () => {
    await assertFails(update(path(), { name: '', ...updatedNow() }));
    await assertFails(update(path(), { color: 'azul', ...updatedNow() }));
    await assertFails(update(path(), { status: 'stopped', ...updatedNow() }));
  });

  it('não nasce marcado para apagar', async () => {
    await assertFails(set(medicationDocPath(uid, 'novo'), { ...validMedication, status: 'deleting', ...stampedNow() }));
  });

  it('marcado para apagar, não volta (RN-16)', async () => {
    await seed({ [path()]: { ...validMedication, status: 'deleting', ...STAMPED_BEFORE } });
    await assertFails(update(path(), { status: 'active', ...updatedNow() }));
  });

  it('inexistente ou marcado para apagar, não recebe agenda nem dose (RN-15)', async () => {
    const { agenda, dose: newDose } = creations();
    const correction = changes().dose;
    await seed({ [path()]: { ...validMedication, status: 'deleting', ...STAMPED_BEFORE } });
    expect(await unexpected(Object.entries({ agenda, newDose, correction }), assertFails)).toEqual([]);
    await remove(path());
    expect(await unexpected(Object.entries({ agenda, newDose, correction }), assertFails)).toEqual([]);
  });
});

describe('identificador do remédio', () => {
  it('tem no máximo 128 letras e é texto, mesmo que o remédio exista', async () => {
    const tooLong = 'm'.repeat(129);
    for (const id of [tooLong, '5']) {
      await seed({ [medicationDocPath(uid, id)]: { ...validMedication, ...STAMPED_BEFORE } });
    }
    await assertFails(set(scheduleDocPath(uid, 'nova'), { ...validSchedule, medicationId: tooLong, ...createdNow() }));
    await assertFails(set(scheduleDocPath(uid, 'nova'), { ...validSchedule, medicationId: 5, ...createdNow() }));
    const path = doseDocPath(uid, doseIdFor(tooLong, dose.day, dose.slotTime));
    await assertFails(set(path, { ...dose, medicationId: tooLong, ...stampedNow() }));
  });
});

describe('agenda', () => {
  it('uma versão gravada não muda (RN-14)', async () => {
    const path = scheduleDocPath(uid, 'versao1');
    await assertFails(update(path, { times: ['09:00'] }));
    await assertFails(set(path, { ...validSchedule, ...createdNow() }));
  });
});

describe('dose', () => {
  it('não é criada de novo (RN-07)', async () => {
    await assertFails(set(doseDocPath(uid, DOSE_ID), { ...dose, ...stampedNow() }));
  });

  it.each([
    ['prevista', DOSE_ID, { day: '2026-12-27', slotTime: '09:00', scheduledFor: PAST }],
    ['se necessário', AS_NEEDED_ID, {}],
  ])('%s: só mudam situação, hora e observação (RN-04, RN-08)', async (_name, id, extra) => {
    await seed({ [medicationDocPath(uid, 'med2')]: { ...validMedication, ...STAMPED_BEFORE } });
    const fields: Fields = {
      medicationId: 'med2', medicationName: 'Remédio B', doseLabel: '2 comprimidos', timeZone: 'UTC', mood: 'bem', ...extra,
    };
    const attempts = Object.entries(fields).map(
      ([field, value]) => [field, () => update(doseDocPath(uid, id), { [field]: value, ...updatedNow() })] as const,
    );
    expect(await unexpected(attempts, assertFails)).toEqual([]);
  });

  it('ao corrigir, o formato continua valendo (RN-09, RN-10)', async () => {
    const path = doseDocPath(uid, DOSE_ID);
    const inTenMinutes = new Date(Date.now() + 600_000);
    await assertFails(update(path, { status: 'skipped', ...updatedNow() }));
    await assertFails(update(path, { takenAt: null, ...updatedNow() }));
    await assertFails(update(path, { takenAt: inTenMinutes, ...updatedNow() }));
    await assertFails(update(doseDocPath(uid, AS_NEEDED_ID), { status: 'skipped', takenAt: null, ...updatedNow() }));
  });
});

describe('exclusão da conta', () => {
  it('depois do marcador, nada é criado nem mudado (RN-17)', async () => {
    await startDeletion();
    expect(await unexpected(Object.entries({ ...creations() }), assertFails)).toEqual([]);
    expect(await unexpected(Object.entries({ ...changes() }), assertFails)).toEqual([]);
    await remove(userDocPath(uid));
    await assertFails(set(userDocPath(uid), stampedNow()));
  });

  it('o lote que cria o marcador também não grava dados (RN-17)', async () => {
    const batch = writeBatch(owner);
    batch.set(doc(owner, accountDeletionDocPath(uid)), {});
    batch.set(doc(owner, medicationDocPath(uid, 'novo')), { ...validMedication, ...stampedNow() });
    await assertFails(batch.commit());
  });

  it('o marcador é vazio e não é apagado (RN-18)', async () => {
    await assertFails(set(accountDeletionDocPath(uid), { reason: 'x' }));
    await startDeletion();
    await assertFails(set(accountDeletionDocPath(uid), { reason: 'x' }));
    await assertFails(remove(accountDeletionDocPath(uid)));
  });
});
