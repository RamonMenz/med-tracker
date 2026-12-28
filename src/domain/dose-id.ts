import type { LocalDay, LocalTime } from '@/types/models';

/** Dois toques, dois aparelhos ou um reenvio chegam ao mesmo documento. As rules conferem o formato. */
export const doseIdFor = (medicationId: string, day: LocalDay, slotTime: LocalTime) =>
  `${medicationId}_${day}_${slotTime}`;
