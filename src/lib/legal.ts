import { APP_NAME } from './app-info';

/**
 * Versão da política que a pessoa precisa ter aceitado. Trocar o valor faz o app pedir a autorização de novo:
 * troque quando mudar o que é guardado, para quê ou com quem.
 */
export const PRIVACY_POLICY_VERSION = '2026-12-28';

/** Quem responde pelos dados e como falar com essa pessoa. Vazios, a política aparece como rascunho (A-09). */
export const PRIVACY_CONTROLLER = { name: '', contact: '' };

export const CONSENT_TEXT = 'Autorizo o uso dos meus dados de remédios, horários e doses para registro e lembretes.';

export const NOT_MEDICAL_ADVICE =
  'O app lembra e registra. Ele não indica remédio nem dose e não substitui o médico ou o farmacêutico.';

interface PolicySection {
  title: string;
  paragraphs: string[];
}

export function privacyPolicy({ name, contact }: typeof PRIVACY_CONTROLLER): PolicySection[] {
  return [
    {
      title: 'Quem responde pelos dados',
      paragraphs: [
        `O responsável pelos dados tratados pelo ${APP_NAME} é ${name || '[nome a informar]'}.`,
        `Para qualquer pedido ou dúvida sobre os seus dados, escreva para ${contact || '[contato a informar]'}.`,
      ],
    },
    {
      title: 'O que é guardado e para quê',
      paragraphs: [
        'Dados de saúde: nome dos remédios, quantidades, horários, datas, doses tomadas ou puladas e as observações que você escrever. Servem para mostrar seus registros, lembrar dos horários e exportar o histórico quando você pedir.',
        'Dados da conta: ao entrar com o Google, o serviço de login recebe seu nome, e-mail, foto e um identificador. Eles servem para reconhecer você e não são copiados para o banco de dados do app.',
        'Registro da autorização: a versão desta política que você aceitou e a data.',
        'O app não confere, não interpreta e não avalia o que você registra.',
      ],
    },
    {
      title: 'O que fica no aparelho',
      paragraphs: [
        'O app guarda no celular ou no navegador uma cópia do necessário para funcionar sem internet, além das suas preferências, como o tema.',
        'No Android, os lembretes são criados pelo próprio celular, sem passar por um servidor. O aviso pode mostrar o nome do remédio na tela bloqueada, e você pode desligar isso.',
        'O arquivo que você exportar fica por sua conta depois de salvo ou compartilhado.',
      ],
    },
    {
      title: 'O que o app não faz',
      paragraphs: [
        'Não vende dados, não mostra anúncios e não usa ferramentas de análise ou rastreamento.',
        'Não envia relatórios de erro.',
      ],
    },
    {
      title: 'Por que o app pode usar esses dados',
      paragraphs: [
        'Os dados de saúde são usados com a sua autorização específica (Lei Geral de Proteção de Dados, artigo 11, inciso I). Os dados da conta são usados para prestar o serviço que você pediu (artigo 7º, inciso V).',
        'Você pode retirar a autorização a qualquer momento, excluindo a conta. Sem ela, não é possível usar o app.',
      ],
    },
    {
      title: 'Quem trata os dados para o app',
      paragraphs: [
        'Google (Firebase): login e banco de dados.',
        'Vercel: entrega da versão Web. Ela não recebe seus registros.',
        'Como qualquer serviço na internet, as duas recebem dados técnicos do acesso, como o endereço IP. Elas são empresas dos Estados Unidos e podem tratar dados fora do Brasil.',
      ],
    },
    {
      title: 'Segurança',
      paragraphs: [
        'Cada conta só lê e altera os próprios dados, e a comunicação com o servidor é criptografada.',
        'Não é criptografia de ponta a ponta: o Google e quem administra o app têm acesso técnico ao banco de dados.',
      ],
    },
    {
      title: 'Por quanto tempo',
      paragraphs: [
        'Os registros ficam guardados enquanto a conta existir ou até você apagá-los.',
        'Ao excluir a conta, em Ajustes, são apagados os remédios, os horários, as doses, o registro da autorização, a cópia deste aparelho e a conta de acesso. Fica só um marcador com o identificador interno da conta, sem dado de saúde, para que um registro atrasado de outro aparelho não reapareça.',
        'Cópias de segurança internas do Google podem levar mais tempo para sumir.',
      ],
    },
    {
      title: 'Seus direitos',
      paragraphs: [
        'Você pode ver, corrigir, exportar e apagar seus registros no próprio app. Também pode pedir informações sobre o uso dos dados e retirar a autorização.',
        'Se achar que um pedido não foi atendido, você pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).',
      ],
    },
    {
      title: 'Mudanças nesta política',
      paragraphs: ['Se mudar o que é guardado, para quê ou com quem, o app mostra a nova versão e pede a sua autorização de novo.'],
    },
  ];
}
