import { correctedRecord, type DoseOutcome, takenAtLocal } from '@/domain/dose-record';
import { instantOf } from '@/domain/schedule';
import { NOTE_MAX_LENGTH, NOTE_TOO_LONG } from '@/lib/schema-fields';
import type { Dose, DoseInput, LocalDay, LocalTime } from '@/types/models';

/** O que a pessoa pode corrigir num registro. Dia e hora são os do relógio de quando a dose foi registrada (DEC-51). */
export interface DoseDraft {
  status: Dose['status'];
  day: LocalDay | null;
  time: LocalTime | null;
  note: string;
}

export type DoseDraftErrors = Partial<Record<'day' | 'time' | 'note', string>>;

/** Numa dose pulada de um dia que passou, o dia em que foi tomada também precisa ser informado (DEC-54). */
export function openRecord(dose: Dose, today: LocalDay): DoseDraft {
  const [day, time] = takenAtLocal(dose)?.split('T') ?? [];
  return { status: dose.status, day: day ?? (dose.day === today ? today : null), time: time ?? null, note: dose.note ?? '' };
}

type Correction = { errors: DoseDraftErrors } | { errors: null; /** `null`: nada mudou. */ record: DoseInput | null };

export function readCorrection(dose: Dose, draft: DoseDraft, now: Date): Correction {
  const errors: DoseDraftErrors = {};
  const note = draft.note.trim() === '' ? null : draft.note.trim();
  if (note !== null && note.length > NOTE_MAX_LENGTH) errors.note = NOTE_TOO_LONG;

  let takenAt: Date | null = null;
  if (draft.status === 'taken') {
    if (draft.day === null) errors.day = 'Escolha o dia.';
    if (draft.time === null) errors.time = 'Informe a hora.';
    if (draft.day !== null && draft.time !== null) {
      // Sem mexer na hora, ficam também os segundos do registro.
      const isSame = takenAtLocal(dose) === `${draft.day}T${draft.time}`;
      takenAt = isSame ? dose.takenAt : instantOf(draft.day, draft.time, dose.timeZone);
      if (!isSame && takenAt !== null && takenAt > now) errors.time = 'Essa hora ainda não chegou.';
    }
  }
  if (Object.keys(errors).length > 0) return { errors };

  // Só a dose tomada tem hora: comparar a hora já compara a situação.
  const isUnchanged = takenAt?.getTime() === dose.takenAt?.getTime() && note === dose.note;
  const outcome: DoseOutcome = takenAt === null ? { status: 'skipped', note } : { status: 'taken', takenAt, note };
  return { errors: null, record: isUnchanged ? null : correctedRecord(dose, outcome) };
}
