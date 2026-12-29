import type { Refusal } from '@/features/offline/unsent-writes';

/** No navegador, o que o servidor recusa não fica guardado. */
export const REFUSAL_TEXT: Record<Refusal, string> = {
  medicationGone: 'Uma mudança não foi salva, porque o remédio foi apagado em outro aparelho.',
  kept: 'O servidor recusou uma mudança, e ela não foi salva. Confira a lista e, se faltar algo, faça de novo.',
};
