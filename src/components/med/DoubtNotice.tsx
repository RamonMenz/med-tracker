import { Text } from '@/components/ui/Text';
import type { DaySlot } from '@/features/doses/day-doses';

/** SEG-04: uma vez na tela, abaixo das doses. Aparece sozinho quando a hora passa e não pode mudar os botões de lugar. */
export function DoubtNotice({ slots }: { slots: DaySlot[] | null }) {
  if (!slots?.some(({ doses }) => doses.some(({ isPastUnrecorded }) => isPastUnrecorded))) return null;
  return <Text variant="caption">Em dúvida sobre uma dose sem registro? Fale com seu médico ou farmacêutico, ou veja a bula.</Text>;
}
