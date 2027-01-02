# Decisões, riscos e glossário — 001 MVP

Fato, hipótese e decisão ficam separados. Uma decisão não é apagada: outra a substitui e cita o número dela.

## 1. Decisões tomadas

### 1.1 Perguntas respondidas antes das specs, em 28/12/2026

| ID | Decisão | Motivo |
|---|---|---|
| DEC-01 | Android e Web; lembretes só no Android; sem iOS | Mesmas plataformas do Aferi; custo zero |
| DEC-02 | Formato do GitHub Spec Kit, sem instalar a ferramenta | Arquivos simples; o Aferi também não a usa |
| DEC-03 | MVP com horários fixos, dias da semana, a cada 4, 6, 8 ou 12 h e "se necessário" só como registro | Cobre os casos comuns sem cálculo de dose |
| DEC-04 | Situações: tomada, pulada e sem registro | Não afirmar o que o app não sabe |
| DEC-05 | O toque no aviso abre as doses do horário; botão "Tomei" no aviso só depois | Precisa de prova em aparelho |
| DEC-06 | Nome do remédio na notificação ligado por padrão, com opção de esconder | Utilidade; a pessoa decide sobre a privacidade |
| DEC-07 | Firebase no plano Spark, sem `functions/` | Sem custo recorrente |
| DEC-08 | Dois projetos Firebase, separados do Aferi | O Aferi testava em produção (D-003) |
| DEC-09 | Branches `main` e `staging`; o resto por PR | Como no Aferi |
| DEC-10 | Repositório público | Proteção de branch e Actions gratuitos |
| DEC-11 | APK próprio primeiro; `SCHEDULE_EXACT_ALARM`, não `USE_EXACT_ALARM` | Política da loja |
| DEC-12 | Sem Crashlytics nem Sentry no MVP | Problemas do Aferi com os dois (E-120, E-189) |
| DEC-13 | Projeto pessoal, sem prazo | — |
| DEC-14 | Adiar por 15 minutos fixos; CSV entra e PDF não | Escopo pequeno |

### 1.2 Propostas desta spec, aprovadas pelo autor em 28/12/2026

Surgiram ao escrever e não estavam nas perguntas.

| ID | Decisão | Alternativa descartada |
|---|---|---|
| DEC-20 | A agenda é feita de versões que não mudam | Editar no lugar, o que reescreveria o passado |
| DEC-21 | Lembretes ligados e nome na notificação valem **por aparelho** | Guardar na conta, como no Aferi |
| DEC-22 | O banco não guarda nome, e-mail, foto nem fuso no perfil | Copiar, como no Aferi |
| DEC-23 | Perto do horário (30 min), "Tomei" usa a hora atual; fora disso, o app pergunta quando foi | Sempre usar a hora atual |
| DEC-24 | Ao mudar a agenda no dia de uma dose já registrada, a pessoa escolhe entre agora e amanhã | Valer sempre já, com risco de aviso a mais |
| DEC-25 | Avisos repetidos para uso contínuo e com data para tratamentos com fim | Só um dos dois tipos ([plano §3.2](./plan.md#32-plano-de-avisos)) |
| DEC-26 | Até 12 horários por remédio e 24 por dia | Limites maiores reduzem os dias agendados |
| DEC-27 | Apagar remédio ou conta exige internet | Exclusão parcial sem rede |
| DEC-28 | Uma quantidade por remédio, igual em todos os horários. Resolve A-07 | Quantidade por horário ("1 de manhã, 2 à noite"). Contorno: cadastrar o remédio duas vezes |
| DEC-29 | O aviso de dose já registrada neste aparelho é filtrado na parte nativa, mesmo com o app fechado. Resolve A-10 | Aceitar um segundo aviso ao viajar para oeste ([plano §3.8](./plan.md#38-prova-dos-lembretes-t-106)) |
| DEC-30 | A versão Web também **abre** sem internet: os arquivos do app ficam guardados no navegador, como no Aferi (`bp-tracker/public/app-sw.js`). Decidida em 28/12/2026; resolve A-13 | Só o Android abrir sem internet |
| DEC-31 | A política de privacidade é uma tela do app (`/privacy`), aberta sem conta. O texto está em `src/lib/legal.ts`, junto da versão que a pessoa aceita | Página HTML à parte, como `bp-tracker/public/privacidade.html`: teria outro texto para manter e não abriria sem internet no Android |
| DEC-32 | A apresentação é uma tela só, sem "Pular" | Quatro passos com "Pular", como no Aferi: o aviso da SEG-09 poderia passar sem ser visto |
| DEC-33 | Sair apaga do aparelho e do navegador tudo o que é da conta, inclusive o que ainda não foi enviado, depois de avisar o que será perdido. Se a conta só perder o acesso, sem sair, os dados esperam por ela até outra entrar | Na Web, guardar no navegador e enviar quando a mesma conta voltar, como no Aferi (D-053): os dados de saúde ficariam no computador depois de sair (E-163, Q-067) |
| DEC-34 | Excluir a conta só começa se a pessoa entrou há até 4 minutos; senão, confirma antes com o Google. O Firebase recusa excluir a conta de acesso depois de 5 minutos | Descobrir isso só na última etapa, como `bp-tracker/src/features/auth/deleteAccount.ts`: os dados já teriam sido apagados, e a exclusão pararia pela metade. A última etapa ainda trata a recusa |
| DEC-35 | Exclusão começada ocupa o app inteiro, numa tela própria (`/delete-account`), até terminar ou a pessoa sair. O aparelho guarda as etapas que o servidor confirmou; em outro aparelho, o marcador avisa, e o app diz que não sabe o que já foi apagado | Diálogo por cima do app, como `bp-tracker/src/features/auth/AccountDeletionProvider.tsx`: o app por trás não consegue mais gravar nada |
| DEC-36 | No Android, a fila guarda **cada gravação**, na ordem em que foi feita, e a gravação nova espera a retomada das antigas | Uma entrada por documento, com as mudanças juntadas, como `bp-tracker/src/features/readings/reading-outbox.ts`: remédio e primeira agenda entram num lote só, e juntar mudanças foi a origem das corridas de E-202 |
| DEC-37 | Se o servidor recusar uma gravação porque o remédio foi apagado em outro aparelho, ela é descartada, e o app avisa. Sem motivo conhecido, o app avisa, guarda e tenta de novo na próxima abertura | Descartar sempre, com perda do que a pessoa escreveu; ou guardar sempre, com o mesmo aviso a cada abertura |
| DEC-38 | Quem começa **hoje** só tem doses previstas nos horários que ainda não passaram, e a tela diz isso. O início não pode ser antes de hoje | Prever o dia inteiro: um remédio cadastrado às 10:00 já apareceria com 08:00 "Sem registro". Aceitar início no passado criaria dias inteiros assim |
| DEC-39 | O formulário mostra todas as recusas de uma vez, ao tocar em Salvar: cada uma no seu campo e, perto do botão, a lista do que falta conferir. Também recusa um período em que nenhuma dose cabe | Uma recusa por vez, ou o botão desligado sem dizer por quê |
| DEC-40 | Na Web, horário e data ficam no campo do próprio navegador, sempre à vista, que segue o idioma dele (pode mostrar "08:00 PM"). A data escolhida aparece também por extenso | Botão que vira campo, como `bp-tracker/src/components/ui/DateTimeField.web.tsx`: ao perder o foco, o campo sumia e o clique em Salvar se perdia (E-161 do Aferi) |
| DEC-41 | A pergunta "A partir de agora" ou "A partir de amanhã" (RF-15) aparece também quando a dose de hoje **já passou sem registro**, porque pode ter sido tomada. Cada opção mostra as doses que ainda faltam hoje; a primeira delas é o primeiro lembrete. A dose registrada hoje **antes** da hora também conta, se a lista de doses já carregou | Perguntar só com a dose registrada, como diz a RF-15: quem tomou e esqueceu de registrar poderia receber uma dose a mais sem aviso |
| DEC-42 | Na tela Mudar, só se grava o que mudou, e nome e agenda entram juntos ou não entram. Corrigir o nome não cria outra versão nem cancela uma mudança marcada para amanhã | Gravar tudo a cada Salvar: a versão nova passaria a valer no lugar da mudança marcada, e um nome salvo sem a agenda deixaria a mudança pela metade |
| DEC-43 | Entre versões, vale a que ainda não subiu do celular; entre as de mesma hora, a de identificador maior, que segue a ordem das decisões | Só a hora de criação: com o relógio do celular atrasado, encerrar sem internet não teria efeito até a internet voltar |
| DEC-44 | Adiar o começo de um remédio que ainda não começou grava antes um encerramento | Só a versão nova: a agenda antiga valeria do começo antigo até o novo |
| DEC-45 | Aceita a marca `deleting`, o remédio some da tela na hora, e o resto é apagado com a pessoa já livre para usar o app. Enquanto não termina, a lista diz isso, sem o nome. Qualquer aparelho da conta continua o que parou: ao abrir com internet e, com o app aberto, a cada minuto | Prender a pessoa numa tela de progresso, como na exclusão da conta: lá não sobra nada para usar; aqui, sobram os outros remédios |
| DEC-46 | Antes de marcar, o app confere a conexão e espera o que este aparelho tinha a enviar. Só diz "Nada foi apagado" quando tem certeza | Marcar direto: sem resposta, não daria para saber se a exclusão começou, e uma mudança da própria pessoa seria recusada depois |
| DEC-47 | No Android, as gravações da **mesma dose** vão uma por vez: corrigir ou desfazer um registro que não subiu espera a resposta dele. Se outro aparelho registrou a dose antes, o que esperava é descartado, com aviso | Mandar tudo logo: um "Desfazer" feito sem internet apagaria o registro que outro aparelho fez nesse meio-tempo, e a dose apareceria "Sem registro" |
| DEC-48 | Quando a dose já tinha outro registro, o app só avisa se ele for diferente (situação, observação ou um minuto ou mais na hora) e diz o que ficou. No Android, a dose recusada sem motivo conhecido continua na tela como pendente | Tirá-la da tela: diria "Sem registro" para uma dose tomada |
| DEC-49 | A falta de um registro só vira "Sem registro" quando o servidor já respondeu. Antes disso: "Carregando o registro…", "Sem registro neste aparelho" (passada) ou "Prevista, sem registro neste aparelho". Se um registro não pôde ser lido, "Situação desconhecida" | Um texto só, com um aviso no fim da tela: quem olha uma dose não veria que ela pode estar registrada em outro aparelho |
| DEC-50 | A linha das doses de ontem fica **abaixo** das de hoje, só aparece com tudo confirmado e abre a tela do dia (`/history/[day]`), a mesma que o Histórico abre | Pôr a linha no topo: ela surge depois, quando o servidor responde, e empurraria os botões na hora do toque |
| DEC-51 | A dose tomada mostra a hora do relógio de quando foi registrada, mesmo depois de uma viagem. Tomada em outro dia, mostra também a data: "Tomada em 29/12/2026 às 00:10" | Converter para o fuso atual: a dose das 08:10 apareceria com outra hora ao lado do horário das 08:00 |
| DEC-52 | As abas entraram com o Histórico (T-701). Até lá, "Remédios" e "Ajustes" eram botões fixos embaixo de Hoje, fora da rolagem: no fim da lista, o que chegava depois os empurrava na hora do toque | Criar agora uma barra com uma aba vazia, ou refazê-la depois com quatro |
| DEC-53 | Um toque a menos de 1 segundo de outro não registra nada, em qualquer botão de registro | Aceitar todos: registrada a dose, os botões dela somem, e um toque duplo cairia no remédio que subiu para o lugar |
| DEC-54 | Em "Outro horário", a dose de um dia que passou pede também o dia: o previsto ou o seguinte. Nada vem marcado | Supor o dia previsto: a dose das 23:50 tomada à 00:10 ficaria com quase 24 horas de erro |
| DEC-55 | Enquanto os registros carregam, não há botões. Sem internet ou com registro ilegível, há: se a dose já tinha registro no servidor, vale o de lá (DEC-48) | Botões desde o começo: sumiriam na hora do toque |
| DEC-56 | "Último registro", nos remédios "se necessário", olha os dois dias anteriores, que são os que o app carrega. Sem a resposta do servidor, diz "neste aparelho" | Buscar o último de qualquer data: mais leituras a cada abertura, para uma informação que o Histórico dá |
| DEC-57 | "Desfazer" aparece por 5 minutos no último registro feito naquele horário (depois de "Tomei todos", em cada dose), e só enquanto o registro é o que foi feito ali. "Corrigir" fica sempre à vista, no lugar onde estava "Tomei" | Deixar "Desfazer" sempre: apagaria um registro antigo com um toque, ou o de outro aparelho, que valeu no lugar do meu |
| DEC-58 | "Corrigir" abre uma tela própria (`/dose/[id]`), com o dia e a hora no relógio de quando a dose foi registrada. O dia só vem marcado se já está no registro ou se a dose é de hoje. Alcança registros de qualquer dia: se não está entre os recentes, o app busca só ele | Corrigir num diálogo: são cinco campos, e não caberiam com a letra no máximo |
| DEC-59 | A observação aparece junto da dose, na tela Hoje e na do dia | Mostrar só ao abrir: quem a escreveu não saberia que ela existe |
| DEC-60 | O texto da SEG-04 aparece uma vez na tela, abaixo das doses, e fala em "uma dose sem registro". Vale também quando a falta do registro ainda não foi confirmada | Repetir "esta dose" em cada uma: seria o texto mais lido da tela e, como aparece sozinho quando a hora passa, mudaria os botões de lugar |
| DEC-61 | Se o servidor deixa de responder com o app aberto, as doses voltam a dizer "Sem registro neste aparelho", como ao abrir sem internet | Valer a primeira resposta até fechar o app: a dose registrada em outro aparelho nesse meio-tempo apareceria como "Sem registro" |
| DEC-62 | O teste de textos proibidos lê todos os textos escritos no código, no `app.json`, em `public/` e nos módulos nativos, com uma lista por regra. As exceções se resolvem na lista, com um exemplo | Conferir só o que cada teste de tela mostra: um aviso raro ficaria de fora |
| DEC-63 | Quatro abas embaixo: Hoje, Remédios, Histórico e Ajustes, com ícone e rótulo de 16 px, que passam para uma segunda linha quando a letra é grande. As telas que se abrem a partir delas ficam por cima, sem a barra | A barra do Aferi (`bp-tracker/app/(app)/_layout.tsx`): rótulo de 12 px e altura fixa, que cortaria a letra grande |
| DEC-64 | O Histórico pede 30 dias por vez, e o que já foi carregado continua ao vivo. Meses vazios são pulados. Ao passar da primeira agenda, uma última consulta traz de uma vez o que houver antes, porque o dia de um registro pode ser corrigido para antes dela. "Não há dias mais antigos." só aparece depois disso, com tudo confirmado | Parar na primeira agenda: um registro corrigido sumiria do Histórico. Contar documentos em vez de dias: um dia poderia sair pela metade, e as doses dele pareceriam sem registro |
| DEC-65 | O Histórico só mostra: registrar e corrigir ficam na tela do dia, que "Abrir" traz. Dias sem dose prevista nem registro não aparecem, e as doses de hoje que ainda não chegaram ficam só em Hoje | Botões em cada linha: numa lista que se rola depressa, um toque sem querer registraria uma dose |
| DEC-66 | O que o Histórico carrega não fica guardado no Android para abrir sem internet. Só os últimos dias, que Hoje já guarda, aparecem nele; dos outros, a tela diz "Sem registro neste aparelho" e, no alto, que a lista pode estar incompleta. No navegador, o Firestore guarda o que já foi aberto | Guardar tudo: a cópia cresceria sem limite, com dado de saúde |
| DEC-67 | O filtro do Histórico é um botão no alto, que diz sempre o que está à vista ("Todos os remédios" ou "Só …") e abre a lista de remédios, com quantidade e situação. Escolher já aplica. Vale até trocar ou fechar o app, e só aparece com dois remédios ou mais. A tela do dia continua mostrando todos | Um filtro que some ao rolar sem dizer nada: esquecido, pareceria faltar dose. Guardar a escolha para a próxima abertura, pelo mesmo motivo |
| DEC-68 | Com o filtro, o app pede ao servidor só as doses daquele remédio, também em partes de 30 dias, até o começo da agenda dele | Esconder os outros remédios do que já foi carregado: para achar um remédio encerrado há um ano, seria preciso ler o ano inteiro de todos |
| DEC-69 | A exportação fica em Ajustes, como diz a RF-50, e leva sempre todos os remédios. O período começa em "Tudo", como no Aferi | No Histórico, como no Aferi (`bp-tracker/app/(app)/history.tsx`): com o filtro ligado, não ficaria claro se o arquivo leva um remédio ou todos |
| DEC-70 | "Últimos 7 dias" são 7 dias inteiros, com hoje; o mesmo para 30. O arquivo vai do dia mais antigo ao mais novo, como se lê uma tabela | 7 × 24 horas, como no Aferi: o primeiro dia viria pela metade, e as doses da manhã sumiriam sem aviso |
| DEC-71 | No arquivo, o texto da pessoa que parece fórmula ou data ganha um apóstrofo na frente, que aparece na planilha | Só fórmulas, como no Aferi: a quantidade "1/2" apareceria como 1º de fevereiro |
| DEC-72 | O app lê o período uma vez, em partes de 30 dias pedidas juntas, e desiste se o servidor passar 10 s sem responder a nenhuma. Se faltar algo, mostra o que e só gera o arquivo com "Exportar mesmo assim". No Android, entram `expo-file-system` e `expo-sharing`, os mesmos do Aferi, sem permissão nova | Prazo único de 10 s: um histórico de anos numa conexão lenta sairia sempre como incompleto |
| DEC-73 | Ao salvar uma dose, só o dia que mudou é refeito no Histórico. Com um ano aberto nele, a RNF-07 é medida com o servidor calado | Medir com o emulador do banco respondendo: ele reenvia o ano inteiro a cada gravação, o que o servidor de verdade não faz ([explicação](../../tools/emulators/README.md)). Fechar as escutas ao sair do Histórico: baixaria tudo de novo a cada visita |
| DEC-74 | O aviso usa a importância alta do Android: além do som, aparece no alto da tela em uso. A pessoa pode baixar isso nas configurações do celular; o app não consegue mudar depois | Importância padrão, como no Aferi (`localReminders.native.ts`): só som e ícone na barra, fáceis de perder com o celular na mão |
| DEC-75 | O toque no aviso abre a tela "Doses do horário", com só as doses daquele dia e horário. O app lê o caminho dos dados do aviso, sem usar um link. "Voltar" leva à tela em que a pessoa estava ou, com o app fechado, a Hoje | Abrir por link, como no desenho inicial: com o app encerrado mas nos recentes, o Android repete um link antigo (visto na T-601). Fechar as telas abertas antes, como no Aferi (`useNotificationRedirect.native.ts`): perderia o que a pessoa estivesse digitando |
| DEC-76 | Um diálogo aberto some enquanto outra tela está por cima e volta com a dele | Deixar: a pergunta "Quando você tomou?" de um horário ficaria sobre as doses de outro, abertas pela notificação |
| DEC-77 | O convite aparece em Hoje e em Remédios, porque a pessoa pode ter cadastrado a partir de qualquer uma das duas. Se ela aceitar e negar a permissão do Android, os lembretes ficam ligados, e as duas telas dizem que nada vai tocar, com um botão que pergunta de novo ou abre as configurações | Desligar de novo, como no Aferi (`requestLocalReminderPermission`): a pessoa tocou em "Ligar" e não veria por que nada mudou |
| DEC-78 | A falta da permissão de alarmes aparece em Ajustes, como diz a RF-36, e na confirmação de quem acabou de ligar. O botão abre a tela do Android já neste app | A lista de todos os apps, como no Aferi: a pessoa teria de procurar o app nela |
| DEC-79 | Sair ou excluir a conta apaga também a escolha dos lembretes, e o convite volta para quem entrar depois. Era o que o modelo de dados dizia; a T-602 não apagava | Manter ligado: os remédios de outra pessoa apareceriam na notificação sem ela ter escolhido |
| DEC-80 | Na Web, depois de cadastrar, mudar, encerrar ou apagar um remédio, a lista e Hoje dizem que, no celular, os lembretes só mudam quando a pessoa abrir o app nele, até a pessoa tocar em "Entendi" | Mostrar sempre: viraria parte do fundo |
| DEC-81 | A explicação da mudança de fuso aparece no alto de Hoje, no Android e na Web, até a pessoa tocar em "Entendi", e de novo só na próxima mudança, inclusive na volta. Não aparece se a hora continuou a mesma (São Paulo e Bahia, por exemplo), no horário de verão ou para quem não tem remédio com horário | Avisar a cada mudança de nome do fuso: diria que algo mudou sem nada ter mudado. Sumir sozinha depois de vista: quem abrisse o app com pressa não leria |
| DEC-82 | O APK de teste sai do GitHub, a cada merge na `staging`, assinado com a chave padrão do Expo. A chave é pública: serve só para o projeto Firebase de teste | EAS, como no Aferi: pede uma primeira build pelo terminal, e o autor configura tudo pelo tablet ou celular. Em produção, ver a DEC-87 |
| DEC-83 | A Vercel publica a `staging` como prévia, fechada por login da Vercel, e a `main` como produção. A página de conferência da T-704 vai junto só na prévia | Publicar a prévia aberta: ninguém além do autor precisa dela |
| DEC-84 | Produção só é montada depois da homologação aprovada e da T-805. O release é o PR `staging` → `main`, com merge commit | Montar os dois ambientes de uma vez: as regras publicadas em produção ficariam velhas antes do primeiro uso, e a política ainda é um rascunho |
| DEC-85 | O APK de homologação é outro app para o Android: pacote `com.ramonmenz.medtracker.teste`, nome com "Teste" na frente e link `medtracker-teste`. Pedido pelo autor em 31/12/2026 | O mesmo pacote nos dois: conferir uma versão nova exigiria desinstalar o app de uso diário |
| DEC-86 | O App Check fica fora do MVP. Quem protege os dados são as regras do banco. Decidido pelo autor em 01/01/2027 | Ligar agora: mais uma configuração em cada ambiente, para um app de uso pessoal. Rever antes de abrir o app para outras pessoas |
| DEC-87 | A chave do APK de produção é criada no aparelho do autor, por uma página da prévia que não consegue enviar nada. A cópia fica com o autor (arquivo e senha em lugares diferentes), e o GitHub a guarda no ambiente `producao`, que só a `main` abre. O APK sai do GitHub: um trabalho compila, sem acesso à chave, e outro só assina | EAS, como no Aferi: a busca de 01/01/2027 não confirmou que dá para pôr a chave nela sem terminal. Criar a chave no GitHub: num repositório público, qualquer conta poderia baixar o arquivo. Assinar junto da compilação: centenas de pacotes do npm rodariam com a chave à mão |
| DEC-88 | O pacote do app de produção é `com.ramonmenz.medtracker`. Não muda depois de publicado. Confirmado pelo autor em 01/01/2027 (era a A-02) | Outro nome, sem o do autor: o pacote não aparece na tela do app |

## 2. Decisões em aberto

| ID | Pergunta | Quem | Até quando | Se nada for decidido |
|---|---|---|---|---|
| A-01 | **Nome comercial** do app | Autor | Antes da Play Store | Segue "med-tracker", no `app.json` |
| A-03 | Tipo da conta da Play (pessoal ou empresa) e data de criação | Autor | T-902 | Supor a regra mais rígida: 12 testadores por 14 dias |
| A-04 | Conferir na fonte as políticas da Play: alarmes exatos, declaração de saúde, política de privacidade | Autor e assistente | T-902 | Não publicar |
| A-05 | Conferir na Anvisa se o app fica fora da RDC 657/2022 | Autor | Antes de qualquer divulgação | Não publicar na loja |
| A-06 | Botão "Tomei" na própria notificação | Autor | Depois do MVP | Continua com dois toques |
| A-09 | Quem é o controlador e qual o contato. O texto da política e da autorização foi aprovado pelo autor em 28/12/2026 | Autor | T-805 | A política aparece como rascunho (`PRIVACY_CONTROLLER` em `src/lib/legal.ts`), e o app não vai para outras pessoas |
| A-11 | Licença do repositório público | Autor | Quando quiser | Sem licença: todos os direitos reservados |
| A-12 | Região dos bancos | Autor | T-003; **não muda depois** | São Paulo (`southamerica-east1`). Confirmada no banco de teste em 31/12/2026; falta a produção, que deve usar a mesma |

## 3. Suposições

- Uma pessoa por conta. Quem cuida de outra pessoa não é atendido no MVP.
- Quem usa sabe o que o médico prescreveu. O app não confere.
- O autor tem ao menos um aparelho Android para as fases 1, 6 e 8.

## 4. Riscos

| ID | Risco | Efeito | Resposta |
|---|---|---|---|
| R-01 | **Aviso não toca ou atrasa** (economia de energia, fabricante, permissão, app parado à força) | Dose não lembrada | SEG-09, RF-36, T-605 e 14 dias de uso |
| R-02 | **Aviso de remédio encerrado**, por mudança feita em outro aparelho | Dose indevida | Aviso na Web (RF-38); a tela do horário mostra a agenda atual; plano refeito ao abrir |
| R-03 | **Aviso repetido** de dose já registrada depois de viagem | Dose em dobro | B-21, DEC-29 |
| R-04 | **Registro errado** (remédio trocado, em dobro ou perdido) | Histórico falso | Identificador calculado, formulário do zero, META-3 |
| R-05 | "Sem registro" lido como "não tomei" | Dose em dobro | SEG-02, SEG-04, SEG-08 |
| R-06 | Nome do remédio visto na tela bloqueada | Exposição de saúde | RF-35, com a escolha antes de ligar |
| R-07 | Exclusão que não apaga tudo | Violação de privacidade | RF-04, T-305 lê o banco depois |
| R-08 | Módulo nativo quebra com atualização do Expo | Adiar e fuso param | T-802; biblioteca com versão fixa |
| R-09 | Passar de 500 alarmes: o Android recusa os novos e também refazer os que existem | Avisos faltando ou na hora do fuso antigo | Teto de 400, conferido antes de agendar |
| R-10 | Cota gratuita esgotada | App só com dados locais até o dia seguinte | Janela curta; T-705 |
| R-11 | Loja ou Anvisa exigirem mais do que o previsto | Publicação adiada | A-04, A-05; o APK próprio não depende disso |
| R-12 | Código copiado do Aferi traz defeito já corrigido lá depois | Defeito repetido | Copiar da `staging` atual, com os testes, e citar a origem no PR |
| R-13 | Repositório público expõe segredo ou dado real | Vazamento | `.gitignore`, dados sintéticos, revisão antes do commit |
| R-14 | Última mudança a chegar vence entre dois aparelhos | Agenda antiga volta | Limite aceito no MVP; mostrar a agenda atual em Hoje |

## 5. O que foi conferido e o que falta

| Assunto | Situação |
|---|---|
| Código e registro do Aferi | Lidos no repositório, em 28/12/2026 |
| Rules do modelo de dados | **Executadas** no emulador do Firestore: 13 testes, 0 falhas |
| `expo-notifications` 57.0.26 | Código do pacote lido e prova no emulador (T-106) |
| Horário de verão no gatilho diário | **Visto** no emulador (T-106); corrige o que o Java do computador indicava |
| Alarmes no Android | Documentação oficial lida |
| App e peças de tela no Android | **Executados** no emulador, Android 14 (T-105); falta um aparelho |
| Limite de 500 alarmes | **Provado** no emulador com Android 14 e no aparelho com Android 17 (T-106); sem fonte oficial |
| Políticas da Play e Anvisa | Só trechos de busca; as páginas não abriram neste ambiente |
| Botão de ação com o app fechado pela biblioteca | **Provado** no emulador com o serviço próprio que estende o dela (T-106) |
| Avisos sem `google-services.json` | **Provado** no emulador e no aparelho (T-106) |
| Login sem `google-services.json` | **Provado** no aparelho, no projeto de teste (T-302) |
| Cota diária | Estimativa (T-705) |

No Aferi, quase tudo do Android foi conferido em **emulador**. O comportamento em aparelho, sobretudo a economia de energia dos fabricantes, é a maior incerteza deste projeto.

## 6. Glossário

| Termo | Significado |
|---|---|
| **Agenda** | Quando e quanto tomar de um remédio. Muda por versões |
| **Alarme exato** | Alarme do Android que toca na hora marcada; depende de permissão |
| **App Check** | Serviço do Firebase que dificulta o uso do banco fora do app |
| **Blaze / Spark** | Plano pago por uso / plano gratuito do Firebase |
| **Cópia local** | Dados guardados no celular para o app funcionar sem internet |
| **Deep link** | Endereço que abre uma tela específica do app |
| **Dose prevista** | Dose que a agenda diz que existe em um dia e horário |
| **Dose registrada** | O que a pessoa informou: tomada ou pulada |
| **Doze** | Economia de energia do Android com o celular parado |
| **Emulador** | Programa que imita o celular ou o Firebase no computador |
| **Encerrar uso** | Parar lembretes de um remédio, mantendo o histórico |
| **FCM** | Serviço do Google que envia notificações pela internet |
| **LGPD** | Lei brasileira de proteção de dados pessoais |
| **Offline / pendente** | Sem internet / registrado no aparelho e ainda não confirmado pelo servidor |
| **PR** | Pedido de mudança no GitHub, revisado antes de entrar |
| **Rules** | Regras do Firestore que decidem quem lê e grava o quê |
| **"Se necessário"** | Remédio sem horário fixo, tomado conforme a orientação recebida |
| **Sem registro** | A hora passou e nada foi informado. Não quer dizer que a dose não foi tomada |
| **Versão da agenda** | Registro imutável de como a agenda ficou a partir de um momento |
| **Zod** | Biblioteca que confere o formato dos dados lidos |
