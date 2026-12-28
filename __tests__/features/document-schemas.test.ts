import { parseDose, parseDoseInput } from '@/features/doses/dose.schema';
import { parseMedication, parseMedicationInput } from '@/features/medications/medication.schema';
import { parseSchedule, parseScheduleInput } from '@/features/medications/schedule.schema';
import { parseConsentInput, parseUserProfile } from '@/features/privacy/user-profile.schema';

import { documentCases, type DocumentCase } from '../../test-utils/document-cases';

const NOW = new Date('2026-12-28T12:00:00Z');
/** Formato em que o Firestore devolve uma data. */
const timestamp = (date: Date) => ({ toDate: () => date });

const parseInput = ({ kind, data }: DocumentCase) => {
  if (kind === 'medication') return parseMedicationInput(data);
  if (kind === 'schedule') return parseScheduleInput(data);
  if (kind === 'dose') return parseDoseInput(data, NOW);
  return parseConsentInput(data);
};

/** O mesmo documento, como volta do banco. */
const parseStored = ({ kind, data }: DocumentCase) => {
  const { id = 'id', ...fields } = data;
  const stored = {
    ...Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, value instanceof Date ? timestamp(value) : value]),
    ),
    createdAt: timestamp(NOW),
    updatedAt: timestamp(NOW),
  };
  if (kind === 'medication') return parseMedication(String(id), stored);
  if (kind === 'schedule') return parseSchedule(String(id), stored);
  if (kind === 'dose') return parseDose(String(id), stored);
  return parseUserProfile({
    createdAt: timestamp(NOW),
    updatedAt: timestamp(NOW),
    privacyConsent: { ...data, acceptedAt: timestamp(NOW) },
  });
};

const cases = documentCases(NOW).map((documentCase) => [`${documentCase.kind}: ${documentCase.name}`, documentCase] as const);
const accepted = cases.filter(([, { isAccepted }]) => isAccepted);
const refused = cases.filter(([, { isAccepted }]) => !isAccepted);

describe('schemas dos documentos', () => {
  it.each(accepted)('aceita ao gravar e ao ler: %s', (_name, documentCase) => {
    expect(parseInput(documentCase)).toEqual(documentCase.data);
    expect(() => parseStored(documentCase)).not.toThrow();
  });

  it.each(refused)('recusa ao gravar: %s', (_name, documentCase) => {
    expect(() => parseInput(documentCase)).toThrow();
  });

  it('converte as datas do Firestore', () => {
    const [, dose] = accepted.find(([name]) => name === 'dose: dose tomada')!;
    expect(parseStored(dose)).toEqual({ ...dose.data, createdAt: NOW, updatedAt: NOW });
  });

  // Uma versão mais nova do app pode gravar um campo que esta não conhece.
  it('ao ler, ignora um campo que não conhece', () => {
    const [, extra] = refused.find(([name]) => name === 'medication: campo extra')!;
    expect(parseStored(extra)).not.toHaveProperty('color');
  });

  // Com o relógio deste aparelho atrasado, a dose registrada em outro parece estar no futuro.
  it('ao ler, não esconde dose com hora no futuro', () => {
    const [, future] = refused.find(([name]) => name === 'dose: tomada daqui a 10 minutos')!;
    expect(() => parseStored(future)).not.toThrow();
  });

  it('perfil sem aceite', () => {
    expect(parseUserProfile({ createdAt: NOW, updatedAt: NOW })).toEqual({
      createdAt: NOW, updatedAt: NOW, privacyConsent: null,
    });
  });

  it.each([null, undefined, 'texto', 1, []])('recusa o que não é documento: %p', (value) => {
    expect(() => parseMedication('id', value)).toThrow();
    expect(() => parseSchedule('id', value)).toThrow();
    expect(() => parseDose('id', value)).toThrow();
    expect(() => parseUserProfile(value)).toThrow();
  });
});
