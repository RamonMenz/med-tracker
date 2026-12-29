import { z } from 'zod';

// Campos usados por mais de um documento. Os mesmos limites estão em `firestore.rules`.

export const NAME_MAX_LENGTH = 80;
export const DOSE_LABEL_MAX_LENGTH = 60;
export const NOTE_MAX_LENGTH = 280;
const ID_MAX_LENGTH = 128;

const DAY = String.raw`\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])`;
const TIME = String.raw`([01]\d|2[0-3]):[0-5]\d`;

export const dayField = z.string().regex(new RegExp(`^${DAY}$`), { message: 'Data inválida.' });
export const timeField = z.string().regex(new RegExp(`^${TIME}$`), { message: 'Horário inválido.' });
export const dayTimeField = z.string().regex(new RegExp(`^${DAY}T${TIME}$`), { message: 'Data ou horário inválido.' });

/** Texto com limite, contado como nas rules: um emoji vale 2. O `max` do Zod contaria 1 e aceitaria o que o servidor recusa. */
const textUpTo = (max: number, message?: string) => z.string().refine(({ length }) => length <= max, { message });
export const requiredText = (max: number, messages: { empty?: string; tooLong?: string } = {}) =>
  textUpTo(max, messages.tooLong).min(1, { message: messages.empty });

export const documentIdField = requiredText(ID_MAX_LENGTH);

export const medicationNameField = requiredText(NAME_MAX_LENGTH, {
  empty: 'Informe o nome do remédio.',
  tooLong: `O nome deve ter no máximo ${NAME_MAX_LENGTH} letras.`,
});

export const doseLabelField = requiredText(DOSE_LABEL_MAX_LENGTH, {
  empty: 'Informe a quantidade.',
  tooLong: `A quantidade deve ter no máximo ${DOSE_LABEL_MAX_LENGTH} letras.`,
});

export const NOTE_TOO_LONG = `A observação deve ter no máximo ${NOTE_MAX_LENGTH} letras.`;
export const noteField = textUpTo(NOTE_MAX_LENGTH, NOTE_TOO_LONG).nullable();

/** Aceita `Date` ou o `Timestamp` do Firestore, reconhecido pelo `toDate()`: este arquivo não importa o SDK. */
export const dateField = z.preprocess((value) => {
  if (typeof value !== 'object' || value === null || !('toDate' in value)) return value;
  return typeof value.toDate === 'function' ? value.toDate() : value;
}, z.date({ message: 'Data inválida.' }));
