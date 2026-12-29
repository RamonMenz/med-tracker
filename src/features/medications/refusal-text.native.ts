import type { Refusal } from '@/features/offline/unsent-writes';

export const REFUSAL_TEXT: Record<Refusal, string> = {
  medicationGone: 'Uma mudança não foi salva, porque o remédio foi apagado em outro aparelho.',
  kept: 'O servidor recusou uma mudança. Ela continua guardada neste celular, e o app tenta de novo na próxima vez que for aberto.',
};
