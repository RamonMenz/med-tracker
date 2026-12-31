import { type MedicationUse, medicationUse } from '@/domain/medication-use';
import { groupBy } from '@/domain/schedule';
import type { LocalDateTime, Medication } from '@/types/models';

import type { MedicationsList } from './medications.repo';

export interface MedicationItem {
  medication: Medication;
  use: MedicationUse;
  /** O remédio ou alguma versão da agenda ainda não chegou ao servidor. */
  isPending: boolean;
}

export type MedicationGroups = Record<MedicationUse['stage'], MedicationItem[]>;

/** Os remédios por situação, em ordem de nome. */
export function groupMedications({ medications, schedules }: MedicationsList, now: LocalDateTime): MedicationGroups {
  const versionsOf = groupBy(schedules, ({ medicationId }) => medicationId);
  const groups: MedicationGroups = { inUse: [], upcoming: [], ended: [], unknown: [] };
  for (const medication of [...medications].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))) {
    const versions = versionsOf.get(medication.id) ?? [];
    const use = medicationUse(versions, now);
    groups[use.stage].push({ medication, use, isPending: medication.isPending || versions.some((version) => version.isPending) });
  }
  return groups;
}

/** Se algum remédio, em uso ou que ainda vai começar, tem horário. */
export function hasFixedTimes(list: MedicationsList, now: LocalDateTime): boolean {
  const { inUse, upcoming } = groupMedications(list, now);
  return [...inUse, ...upcoming].some(({ use }) => use.stage !== 'unknown' && use.schedule.kind === 'fixed');
}
