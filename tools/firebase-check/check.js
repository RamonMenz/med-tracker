// Confere no Firebase real o que o emulador não prova (T-704). Uso: ver README.md.
import { initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver, connectAuthEmulator, GoogleAuthProvider, initializeAuth, inMemoryPersistence, signInWithCredential, signInWithPopup,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDocsFromServer, initializeFirestore, limit, orderBy, query, serverTimestamp,
  setDoc, Timestamp, where, writeBatch,
} from 'firebase/firestore';

const RACES = 300;
const PREFIX = 'conferencia-';
/** Se um dos aparelhos quase nunca vence, os pedidos não chegaram juntos, e a conferência não prova nada. */
const MIN_WINS = RACES / 10;
const NO_ANSWER_MS = 30_000;
const STEP_MS = 0.5;
const MAX_HEAD_START_MS = 40;

const element = (id) => document.getElementById(id);
const say = (text) => { element('progress').textContent = text; };

const HINTS = {
  'auth/unauthorized-domain': `Inclua ${location.hostname} em Authentication > Settings > Authorized domains.`,
  'auth/operation-not-allowed': 'Ative o Google em Authentication > Sign-in method.',
  'auth/configuration-not-found': 'Ative o Google em Authentication > Sign-in method.',
  'auth/popup-blocked': 'Permita janelas pop-up para esta página e tente de novo.',
  'auth/popup-closed-by-user': 'A janela do Google foi fechada. Tente de novo.',
  'auth/internal-error': 'O login do Google não abriu. Confira a internet e se algum bloqueador impede o site do Google.',
  'auth/invalid-api-key': 'Confira a EXPO_PUBLIC_FIREBASE_API_KEY, no .env.local ou na Vercel.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Confira a EXPO_PUBLIC_FIREBASE_API_KEY, no .env.local ou na Vercel.',
  'permission-denied': 'As regras do banco ainda não foram publicadas (T-205), ou a exclusão desta conta foi começada no app.',
  'failed-precondition': 'O índice ainda não existe ou não terminou de ser criado (T-205).',
  'not-found': 'O banco do Firestore ainda não foi criado (T-003).',
  unavailable: 'Sem conexão, ou o banco ainda não foi criado (T-003).',
  'no-answer': 'O servidor não respondeu. Confira a internet e se o banco foi criado (T-003).',
};
const codeOf = (error) => error?.code ?? String(error);
const explain = (error) => `${codeOf(error)}. ${HINTS[codeOf(error)] ?? 'Causa desconhecida: mande este texto.'}`;

/** Sem rede, o SDK esperaria para sempre. */
function answered(promise) {
  let timer;
  const noAnswer = new Promise((_, reject) => { timer = setTimeout(() => reject({ code: 'no-answer' }), NO_ANSWER_MS); });
  return Promise.race([promise, noAnswer]).finally(() => clearTimeout(timer));
}

/** Um aparelho: login e banco próprios, só na memória. Nada da conta fica no navegador. */
function openDevice(name, { isEmulated, options }) {
  const app = initializeApp(options, name);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  const firestore = initializeFirestore(app, {});
  if (isEmulated) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  }
  return { auth, firestore };
}

/** As regras só aceitam quem entrou com o Google. O segundo aparelho usa a mesma autorização, sem outra janela. */
async function signInBoth([first, second], isEmulated) {
  const credential = isEmulated
    ? GoogleAuthProvider.credential(JSON.stringify({ sub: 'conta-de-teste', email: 'pessoa@example.com', email_verified: true }))
    : GoogleAuthProvider.credentialFromResult(await signInWithPopup(first.auth, new GoogleAuthProvider()));
  if (isEmulated) await signInWithCredential(first.auth, credential);
  const { user } = await signInWithCredential(second.auth, credential);
  return user.uid;
}

const dosesOf = ({ firestore }, uid) => collection(firestore, `users/${uid}/doses`);
const medicationsOf = ({ firestore }, uid) => collection(firestore, `users/${uid}/medications`);

function dayBefore(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toLocaleDateString('sv');
}

/** Cria a dose como o app na Web: grava o documento inteiro, sem perguntar antes se ele existe. */
function createDose(device, uid, { id, medicationId, day, slotTime }, status) {
  const now = serverTimestamp();
  return answered(setDoc(doc(dosesOf(device, uid), id), {
    medicationId, medicationName: 'Remédio de mentira', doseLabel: '1 comprimido', day, slotTime,
    scheduledFor: Timestamp.fromDate(new Date(`${day}T${slotTime}:00`)),
    status, takenAt: status === 'taken' ? Timestamp.now() : null, timeZone: 'America/Sao_Paulo', note: null, createdAt: now, updatedAt: now,
  })).then(() => 'accepted', codeOf);
}

/** Cada dose num minuto diferente, espalhadas por três dias que já passaram. */
function doseAt(medicationId, index) {
  const minute = Math.floor(index / 3);
  const slotTime = [Math.floor(minute / 60), minute % 60].map((part) => String(part).padStart(2, '0')).join(':');
  const day = dayBefore(1 + (index % 3));
  return { id: `${medicationId}_${day}_${slotTime}`, medicationId, day, slotTime };
}

const { port1, port2 } = new MessageChannel();
const yieldTurn = () => new Promise((resolve) => { port1.onmessage = resolve; port2.postMessage(null); });

/** `setTimeout` arredondaria para vários milissegundos; parar a página impediria o primeiro pedido de sair. */
async function holdFor(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) await yieldTurn();
}

/**
 * Os dois aparelhos criam a mesma dose juntos: um diz "tomada", o outro, "pulada".
 * Enviar junto não é chegar junto: quem venceu sai um pouco depois na vez seguinte, até os dois empatarem.
 */
async function race(devices, uid, medicationId) {
  const outcomes = [];
  let headStart = 0;
  for (let index = 0; index < RACES; index += 1) {
    const dose = doseAt(medicationId, index);
    const statuses = index % 2 === 0 ? ['taken', 'skipped'] : ['skipped', 'taken'];
    const early = headStart >= 0 ? 0 : 1;
    const answers = [];
    answers[early] = createDose(devices[early], uid, dose, statuses[early]);
    await holdFor(Math.abs(headStart));
    answers[1 - early] = createDose(devices[1 - early], uid, dose, statuses[1 - early]);
    const [first, second] = await Promise.all(answers);
    // Sem resposta, as outras tentativas esperariam o mesmo, uma a uma.
    if (first === 'no-answer' || second === 'no-answer') throw { code: 'no-answer' };
    outcomes.push({ id: dose.id, answers: [first, second], accepted: statuses.filter((_, device) => [first, second][device] === 'accepted') });
    // `headStart` positivo: o aparelho 1 sai antes.
    if (first !== second) headStart = Math.max(-MAX_HEAD_START_MS, Math.min(MAX_HEAD_START_MS, headStart + (first === 'accepted' ? -STEP_MS : STEP_MS)));
    if (index % 10 === 9) say(`Criando a mesma dose nos dois aparelhos: ${index + 1} de ${RACES}…`);
  }
  return outcomes;
}

/** As consultas do Histórico com o filtro de um remédio (`constraintsOf`, em src/features/doses/doses.repo.ts). */
async function filterHistory(device, uid, medicationId) {
  const [newest, middle] = [dayBefore(1), dayBefore(2)];
  const scopes = [[where('day', '>=', middle), where('day', '<=', newest)], [where('day', '<=', middle)], [where('day', '>=', middle)]];
  const found = [];
  for (const scope of scopes) {
    const source = query(dosesOf(device, uid), ...scope, where('medicationId', '==', medicationId), orderBy('day', 'desc'));
    found.push((await answered(getDocsFromServer(source))).docs.map((item) => item.data().day));
  }
  const isNewestFirst = (days) => days.every((day, index) => index === 0 || days[index - 1] >= day);
  // Três dias com 100 doses cada e, no mais recente, a da criação repetida.
  return found.map((days) => days.length).join() === '201,200,201' && found.every(isNewestFirst);
}

/** Também tira o que sobrou de uma conferência interrompida. Só toca no que esta página criou. */
async function cleanUp(device, uid) {
  const { docs } = await answered(getDocsFromServer(medicationsOf(device, uid)));
  for (const medication of docs.filter(({ id }) => id.startsWith(PREFIX))) {
    const itsDoses = query(dosesOf(device, uid), where('medicationId', '==', medication.id), limit(400));
    for (;;) {
      const page = await answered(getDocsFromServer(itsDoses));
      if (page.empty) break;
      const batch = writeBatch(device.firestore);
      for (const dose of page.docs) batch.delete(dose.ref);
      await answered(batch.commit());
    }
    await answered(deleteDoc(medication.ref));
  }
}

async function check(devices, uid) {
  const [device, other] = devices;
  const medicationId = `${PREFIX}${Date.now()}`;
  const now = serverTimestamp();
  const medication = { name: 'Remédio de mentira', note: null, status: 'active', createdAt: now, updatedAt: now };
  await answered(setDoc(doc(medicationsOf(device, uid), medicationId), medication));

  // Uma depois da outra: se a segunda passar, as regras publicadas não são as do projeto.
  const repeated = doseAt(medicationId, RACES);
  const inTurn = [await createDose(device, uid, repeated, 'taken'), await createDose(other, uid, repeated, 'skipped')];

  const outcomes = await race(devices, uid, medicationId);
  say('Lendo o que ficou no banco…');
  const { docs } = await answered(getDocsFromServer(query(dosesOf(device, uid), where('medicationId', '==', medicationId))));
  const stored = new Map(docs.map((item) => [item.id, item.data().status]));

  const both = outcomes.filter(({ accepted }) => accepted.length === 2).length;
  const one = outcomes.filter(({ answers, accepted }) => accepted.length === 1 && answers.includes('permission-denied'));
  const wrong = one.filter(({ id, accepted }) => stored.get(id) !== accepted[0]).length;
  const others = outcomes.filter((outcome) => outcome.accepted.length < 2 && !one.includes(outcome));
  const wins = [0, 1].map((position) => one.filter(({ answers }) => answers[position] === 'accepted').length);

  const isTurnRight = inTurn.join() === 'accepted,permission-denied';
  const isRaceRight = one.length === RACES && wrong === 0;
  const isRace = Math.min(...wins) >= MIN_WINS;
  const lines = [
    `Criação repetida, uma depois da outra: ${isTurnRight ? 'PASSOU, a segunda foi recusada' : `FALHOU (${inTurn.join(' e ')})`}`,
    `Criação ao mesmo tempo, ${RACES} vezes: ${!isRaceRight ? 'FALHOU' : isRace ? 'PASSOU' : 'INCONCLUSIVO, um aparelho venceu quase sempre'}`,
    `  uma aceita e uma recusada: ${one.length} (venceu o aparelho 1 em ${wins[0]}, e o 2 em ${wins[1]})`,
    `  as duas aceitas: ${both}`,
    `  ficou no banco o registro recusado: ${wrong}`,
    `  outra resposta: ${others.length}${others.length > 0 ? ` (${[...new Set(others.flatMap(({ answers }) => answers))].join(', ')})` : ''}`,
  ];
  try {
    say('Consultando o Histórico com o filtro…');
    lines.push(`Filtro por remédio: ${(await filterHistory(device, uid, medicationId)) ? 'PASSOU, o índice existe' : 'FALHOU, a lista não veio certa'}`);
  } catch (error) {
    lines.push(`Filtro por remédio: FALHOU. ${explain(error)}`);
  }
  return lines;
}

async function run(devices, isEmulated) {
  const lines = [`Conferência da T-704 em ${new Date().toLocaleString('pt-BR')}${isEmulated ? ', no EMULADOR' : ''}`];
  try {
    say('Entrando…');
    const uid = await signInBoth(devices, isEmulated);
    say('Preparando…');
    await cleanUp(devices[0], uid);
    try {
      lines.push(...(await check(devices, uid)));
    } finally {
      say('Apagando os dados de mentira…');
      await cleanUp(devices[0], uid).then(
        () => lines.push('Dados de mentira: apagados'),
        (error) => lines.push(`Dados de mentira: podem ter sobrado (${codeOf(error)}). Abra a página de novo para apagar`),
      );
    }
  } catch (error) {
    lines.push(`PAROU: ${explain(error)}`);
  }
  return lines.join('\n');
}

const config = await (await fetch('./config.json')).json();
const devices = ['aparelho-1', 'aparelho-2'].map((name) => openDevice(name, config));
element('project').textContent = config.options.projectId;
element('start').disabled = false;
element('start').addEventListener('click', async () => {
  element('start').disabled = true;
  element('result').hidden = true;
  element('copy').hidden = true;
  element('result').textContent = await run(devices, config.isEmulated);
  say('Pronto.');
  element('result').hidden = false;
  element('copy').hidden = false;
  element('start').disabled = false;
});
element('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(element('result').textContent);
  say('Copiado.');
});
