import { doseIdFor } from '@/domain/dose-id';

/**
 * Os mesmos casos passam pelos schemas (`__tests__/features/document-schemas.test.ts`) e pelas
 * rules (`tests/document-contract.rules.test.ts`). Se um dos dois mudar sozinho, um teste falha.
 */
export type DocumentCase = {
  name: string;
  kind: 'medication' | 'schedule' | 'dose' | 'consent';
  isAccepted: boolean;
  /** Campos de quem grava, sem as datas do servidor. Na dose, `id` é o do documento. */
  data: Record<string, unknown>;
};

export const MEDICATION_ID = 'med1';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const letters = (count: number) => 'ç'.repeat(count);
const times = (count: number) => Array.from({ length: count }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);

export const validMedication = { name: 'Remédio A', note: null, status: 'active' };
export const validSchedule = {
  medicationId: MEDICATION_ID,
  kind: 'fixed',
  doseLabel: '1 comprimido',
  times: ['08:00', '20:00'],
  weekdays: null,
  intervalHours: null,
  effectiveFrom: '2026-12-28T00:00',
  endDate: null,
};
const interval = { kind: 'interval', intervalHours: 8, times: ['06:00', '14:00', '22:00'] };
const withoutTimes = { times: [], weekdays: null, intervalHours: null };

/** `undefined` numa mudança tira o campo do documento. */
function build(base: Record<string, unknown>, change: Record<string, unknown>) {
  return Object.fromEntries(Object.entries({ ...base, ...change }).filter(([, value]) => value !== undefined));
}

export const validDose = (now: Date) => ({
  medicationId: MEDICATION_ID,
  medicationName: 'Remédio A',
  doseLabel: '1 comprimido',
  day: '2026-12-28',
  slotTime: '08:00',
  scheduledFor: new Date(now.getTime() - HOUR),
  status: 'taken',
  takenAt: new Date(now.getTime() - HOUR),
  timeZone: 'America/Sao_Paulo',
  note: null,
});
export const AS_NEEDED = { slotTime: null, scheduledFor: null };

export function documentCases(now: Date): DocumentCase[] {
  const fromNow = (ms: number) => new Date(now.getTime() + ms);
  const dose = validDose(now);
  const asNeeded = { ...AS_NEEDED, id: 'gerado' };

  const accepts = (kind: DocumentCase['kind'], base: Record<string, unknown>) => (name: string, change = {}) => ({
    name, kind, isAccepted: true, data: build(base, change),
  });
  const refuses = (kind: DocumentCase['kind'], base: Record<string, unknown>) => (name: string, change: object) => ({
    name, kind, isAccepted: false, data: build(base, { ...change }),
  });
  const withoutEachField = (refuse: ReturnType<typeof refuses>, base: object) =>
    Object.keys(base).map((field) => refuse(`sem o campo ${field}`, { [field]: undefined }));
  const withDoseId = (doseCase: DocumentCase): DocumentCase => {
    const { medicationId, day, slotTime } = doseCase.data;
    const id = doseCase.data.id ?? doseIdFor(String(medicationId), String(day), String(slotTime));
    return { ...doseCase, data: { ...doseCase.data, id } };
  };

  const [goodMedication, badMedication] = [accepts('medication', validMedication), refuses('medication', validMedication)];
  const [goodSchedule, badSchedule] = [accepts('schedule', validSchedule), refuses('schedule', validSchedule)];
  const [goodDose, badDose] = [accepts('dose', dose), refuses('dose', dose)];
  const [goodConsent, badConsent] = [accepts('consent', { version: '1' }), refuses('consent', { version: '1' })];

  return [
    goodMedication('remédio sem observação'),
    goodMedication('observação vazia', { note: '' }),
    goodMedication('nome e observação no limite', { name: letters(80), note: letters(280) }),
    // Um emoji conta como duas letras, nos dois lados.
    goodMedication('nome com 40 emojis', { name: '💊'.repeat(40) }),
    badMedication('nome com 41 emojis', { name: '💊'.repeat(41) }),
    badMedication('nome vazio', { name: '' }),
    badMedication('nome com 81 letras', { name: letters(81) }),
    badMedication('nome que não é texto', { name: 10 }),
    badMedication('nome em lista', { name: ['Remédio A'] }),
    badMedication('observação com 281 letras', { note: letters(281) }),
    badMedication('observação em lista', { note: ['com água'] }),
    badMedication('situação desconhecida', { status: 'stopped' }),
    badMedication('campo extra', { color: 'azul' }),
    ...withoutEachField(badMedication, validMedication),

    goodSchedule('horários fixos todos os dias'),
    goodSchedule('horários fixos em alguns dias, com fim', { weekdays: [2, 4, 6], endDate: '2027-01-05' }),
    goodSchedule('termina no dia em que começa', { endDate: '2026-12-28' }),
    goodSchedule('doze horários', { times: times(12) }),
    goodSchedule('os sete dias', { weekdays: [1, 2, 3, 4, 5, 6, 7] }),
    goodSchedule('quantidade no limite', { doseLabel: letters(60) }),
    goodSchedule('a cada 8 horas', interval),
    goodSchedule('a cada 4 horas', { ...interval, intervalHours: 4, times: times(6) }),
    goodSchedule('a cada 12 horas', { ...interval, intervalHours: 12, times: times(2) }),
    goodSchedule('se necessário', { ...withoutTimes, kind: 'asNeeded' }),
    goodSchedule('se necessário, com fim', { ...withoutTimes, kind: 'asNeeded', endDate: '2027-01-05' }),
    goodSchedule('encerrada', { ...withoutTimes, kind: 'stopped' }),
    badSchedule('tipo desconhecido', { kind: 'monthly' }),
    badSchedule('sem horário', { times: [] }),
    badSchedule('treze horários', { times: times(13) }),
    badSchedule('horário repetido', { times: ['08:00', '08:00'] }),
    badSchedule('horário 25:00', { times: ['25:00'] }),
    badSchedule('horário 24:00', { times: ['24:00'] }),
    badSchedule('horário sem zero à esquerda', { times: ['8:00'] }),
    badSchedule('dois horários num texto só', { times: ['08:00,09:00'] }),
    badSchedule('horário que não é texto', { times: [800] }),
    badSchedule('horários que não são lista', { times: '08:00' }),
    badSchedule('dia da semana 0', { weekdays: [0] }),
    badSchedule('dia da semana 8', { weekdays: [8] }),
    badSchedule('dia da semana repetido', { weekdays: [2, 2] }),
    badSchedule('nenhum dia da semana', { weekdays: [] }),
    badSchedule('dias da semana que não são lista', { weekdays: '2' }),
    badSchedule('intervalo em horários fixos', { intervalHours: 12 }),
    badSchedule('a cada 5 horas', { ...interval, intervalHours: 5 }),
    badSchedule('a cada 3 horas, que também fecha o dia', { ...interval, intervalHours: 3, times: times(8) }),
    badSchedule('a cada 8 horas com um horário inválido', { ...interval, times: ['06:00', '14:00', '25:00'] }),
    badSchedule('a cada 8 horas com dois horários', { ...interval, times: ['06:00', '14:00'] }),
    badSchedule('a cada 8 horas em alguns dias', { ...interval, weekdays: [2] }),
    badSchedule('intervalo sem dizer de quanto', { ...interval, intervalHours: null }),
    badSchedule('se necessário com horário', { kind: 'asNeeded' }),
    badSchedule('se necessário com texto vazio nos horários', { ...withoutTimes, kind: 'asNeeded', times: '' }),
    badSchedule('encerrada com dias da semana', { ...withoutTimes, kind: 'stopped', weekdays: [2] }),
    badSchedule('encerrada com intervalo', { ...withoutTimes, kind: 'stopped', intervalHours: 8 }),
    badSchedule('sem quantidade', { doseLabel: '' }),
    badSchedule('quantidade com 61 letras', { doseLabel: letters(61) }),
    badSchedule('início sem horário', { effectiveFrom: '2026-12-28' }),
    badSchedule('início com espaço no lugar do T', { effectiveFrom: '2026-12-28 00:00' }),
    badSchedule('início no mês 13', { effectiveFrom: '2026-13-01T00:00' }),
    badSchedule('início às 25:00', { effectiveFrom: '2026-12-28T25:00' }),
    badSchedule('início com texto a mais', { effectiveFrom: '2026-12-28T00:00T00:00' }),
    badSchedule('fim antes do início', { endDate: '2026-12-27' }),
    badSchedule('fim que não é data', { endDate: 'amanhã' }),
    badSchedule('sem remédio', { medicationId: '' }),
    badSchedule('campo extra', { reminder: true }),
    ...withoutEachField(badSchedule, validSchedule),

    ...[
      goodDose('dose tomada'),
      goodDose('dose pulada', { status: 'skipped', takenAt: null }),
      goodDose('dose se necessário', asNeeded),
      goodDose('registrada um pouco antes da hora', { scheduledFor: fromNow(HOUR) }),
      goodDose('prevista para daqui a 35 horas', { scheduledFor: fromNow(35 * HOUR) }),
      goodDose('relógio 4 minutos adiantado', { takenAt: fromNow(4 * MINUTE) }),
      goodDose('observação no limite', { note: letters(280) }),
      badDose('tomada sem hora', { takenAt: null }),
      badDose('pulada com hora', { status: 'skipped' }),
      badDose('se necessário pulada', { ...asNeeded, status: 'skipped', takenAt: null }),
      badDose('tomada daqui a 10 minutos', { takenAt: fromNow(10 * MINUTE) }),
      badDose('prevista para daqui a 37 horas', { scheduledFor: fromNow(37 * HOUR) }),
      badDose('horário sem o instante previsto', { scheduledFor: null }),
      badDose('instante previsto sem horário', { slotTime: null, id: 'gerado' }),
      badDose('identificador de outro dia', { id: doseIdFor(MEDICATION_ID, '2026-12-27', '08:00') }),
      badDose('identificador de outro remédio', { id: doseIdFor('med2', '2026-12-28', '08:00') }),
      badDose('horário 25:00', { slotTime: '25:00' }),
      badDose('dia que não existe no calendário', { day: '2026-12-32' }),
      badDose('situação desconhecida', { status: 'forgotten' }),
      badDose('hora que não é data', { takenAt: '08:10' }),
      badDose('instante previsto que não é data', { scheduledFor: '08:00' }),
      badDose('sem o nome do remédio', { medicationName: '' }),
      badDose('sem a quantidade', { doseLabel: '' }),
      badDose('sem fuso', { timeZone: '' }),
      badDose('fuso com 65 letras', { timeZone: letters(65) }),
      badDose('observação com 281 letras', { note: letters(281) }),
      badDose('observação com 141 emojis', { note: '💊'.repeat(141) }),
      badDose('campo extra', { mood: 'bem' }),
      ...withoutEachField(badDose, dose),
    ].map(withDoseId),

    goodConsent('aceite'),
    goodConsent('versão no limite', { version: letters(32) }),
    badConsent('versão vazia', { version: '' }),
    badConsent('versão com 33 letras', { version: letters(33) }),
    badConsent('campo extra no aceite', { name: 'Pessoa' }),
    ...withoutEachField(badConsent, { version: '1' }),
  ];
}
