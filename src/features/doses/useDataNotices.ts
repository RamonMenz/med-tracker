import { useMedications } from '@/features/medications/MedicationsProvider';

import { knowledgeOf } from './day-doses';
import { useDoses } from './DosesProvider';

/** O que pode estar faltando nas doses à vista, em texto. Vazio: está tudo confirmado, ou ainda carregando. */
export function useDataNotices(): string[] {
  const medications = useMedications();
  const doses = useDoses();
  const knowledge = knowledgeOf(doses);
  const isUnconfirmed = medications.list?.isConfirmed === false || knowledge === 'device';

  const notices: string[] = [];
  if (medications.hasFailed || doses.hasFailed) {
    notices.push('Não foi possível ler todos os seus dados. Verifique a conexão e abra o app de novo.');
  } else if (isUnconfirmed) {
    notices.push('Mostrando o que está guardado neste aparelho. O servidor ainda não respondeu.');
  }
  if ((medications.list?.unreadableCount ?? 0) > 0) notices.push('Parte dos seus remédios não pôde ser lida, e pode faltar alguma dose aqui.');
  if ((doses.list?.unreadableCount ?? 0) > 0) {
    notices.push('Parte dos registros não pôde ser lida. Por isso, algumas doses aparecem com "Situação desconhecida".');
  }
  return notices;
}
