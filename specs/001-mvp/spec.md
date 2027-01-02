# Especificação 001 — MVP: lembrar e registrar doses

**Situação:** aprovada pelo autor em 28/12/2026 (T-001). O que já está pronto e o que falta estão nas [tarefas](./tasks.md).

**Documentos:** [constituição](../../constitution.md) · [plano](./plan.md) · [modelo de dados](./data-model.md) · [tarefas](./tasks.md) · [decisões, riscos e glossário](./decisions.md)

Esta spec diz **o que** o app faz. O **como** está no plano.

## 1. Problema e objetivo

Quem toma remédios diferentes em horários diferentes precisa lembrar de cada um e, depois, saber o que tomou.

**Objetivo:** avisar na hora e deixar registrar a dose em poucos segundos, com um histórico confiável para consultar ou levar à consulta.

**Metas mensuráveis**

| ID | Meta | Como medir |
|---|---|---|
| META-1 | Registrar uma dose em **até 2 toques** a partir da notificação, perto do horário, com o aparelho desbloqueado e a conta aberta | Teste no emulador Android e em aparelho |
| META-2 | Registrar pela tela Hoje em **1 toque**, perto do horário | Teste da Web |
| META-3 | Nenhuma dose registrada se perde ou aparece em dobro, com quedas de rede e fechamento do app | Teste de uso ao acaso |

## 2. Quem usa e onde

- Uma pessoa que cuida dos próprios remédios, inclusive idosa, com uma conta Google.
- **Android:** tudo, inclusive lembretes.
- **Web:** cadastrar, registrar e consultar. **Sem lembretes**, e a tela diz isso.

## 3. Requisitos funcionais

Os critérios usam Dado/Quando/Então. Os textos entre aspas são propostas; o sentido é obrigatório.

### 3.1 Conta e consentimento

**RF-01 — Entrar com o Google.** Como pessoa usuária, quero entrar com minha conta Google para ter meus dados em mais de um aparelho.
- **Dado** que já entrei, **quando** fecho e reabro o app, mesmo sem internet, **então** continuo na minha conta.
- **Dado** que estou sem internet, **quando** tento entrar, **então** o app diz que falta conexão, sem código de erro.
- **Dado** que cancelo a janela do Google, **quando** volto, **então** vejo a tela de entrada, sem mensagem de falha.

**RF-02 — Autorizar o uso dos dados.** Como pessoa usuária, quero saber o que é guardado antes de cadastrar um remédio.
- **Dado** que não aceitei a versão atual da política, **quando** abro qualquer tela, inclusive por uma notificação, **então** vejo primeiro o pedido de autorização.
- **Dado** que aceitei, **quando** o servidor confirma, **então** a versão e a hora do servidor ficam gravadas, e o app abre.

**RF-03 — Sair.** Como pessoa usuária, quero sair sem deixar dados no aparelho.
- **Dado** que há registros não enviados, **quando** toco em Sair, **então** o app avisa quais tipos de registro faltam enviar e o que acontece com eles, e pede confirmação.
- **Dado** que saí no Android, **quando** outra pessoa usa o aparelho, **então** nenhum lembrete meu toca, e a cópia local foi apagada.

**RF-04 — Excluir a conta.** Como pessoa usuária, quero apagar tudo o que o app guarda sobre mim.
- **Dado** que confirmei a exclusão, **quando** ela termina, **então** remédios, agendas, doses, perfil e conta de acesso não existem mais, e o aparelho não tem cópia nem lembrete.
- **Dado** que a exclusão parou no meio, **quando** abro o app de novo, **então** ele diz o que já foi apagado e permite continuar.
- **Dado** que estou sem internet, **quando** peço para excluir a conta, **então** o app diz que é preciso conexão, e nada é apagado.
- **Dado** que outro aparelho tinha um registro não enviado, **quando** ele volta à internet depois da exclusão, **então** o registro é recusado, e nada reaparece.
- **Dado** que o Google exige confirmar a identidade, **quando** isso ocorre, **então** o app explica e oferece o botão para confirmar.

### 3.2 Remédios e agenda

**RF-10 — Cadastrar um remédio.** Como pessoa usuária, quero cadastrar o remédio com o nome e a quantidade que estão na minha receita.
- **Dado** que abri o cadastro, **quando** informo nome, quantidade em texto livre ("1 comprimido") e quando tomo, **então** o remédio aparece na lista e as próximas doses aparecem em Hoje.
- **Dado** que falta o nome, a quantidade ou o horário, **quando** toco em Salvar, **então** o campo que falta é indicado em texto, e nada é gravado.
- O app não completa nomes nem sugere quantidades (SEG-01).

**RF-11 — Horários fixos e dias da semana.** Como pessoa usuária, quero escolher horários e, se preciso, os dias.
- **Dado** 08:00 e 20:00 em segunda, quarta e sexta, **quando** salvo, **então** há doses previstas só nesses dias e horários.
- **Dado** dois horários iguais no mesmo remédio, **quando** toco em Salvar, **então** o app recusa e explica.
- Limite de 12 horários por remédio e de 24 horários diferentes por dia somando todos.

**RF-12 — A cada X horas.** Como pessoa usuária, quero informar "a cada 8 horas" e o primeiro horário.
- **Dado** "a cada 8 horas" a partir das 06:00, **quando** confiro antes de salvar, **então** vejo 06:00, 14:00 e 22:00, todos os dias.
- Só há as opções de 4, 6, 8 e 12 horas, que dividem o dia em partes iguais.

**RF-13 — Início e fim.** Como pessoa usuária, quero informar quando o tratamento começa e termina.
- **Dado** fim em 05/01, **quando** chega 06/01, **então** não há dose prevista nem lembrete, mesmo sem abrir o app desde o cadastro, dentro do prazo do RF-31.
- **Dado** início em uma data futura, **quando** ela ainda não chegou, **então** o remédio aparece como "Começa em…", sem doses em Hoje.

**RF-14 — "Se necessário".** Como pessoa usuária, quero registrar um remédio que tomo só às vezes.
- **Dado** um remédio "se necessário", **quando** abro Hoje, **então** ele aparece em um grupo próprio, sem horário, sem lembrete e sem "sem registro".

**RF-15 — Mudar a agenda.** Como pessoa usuária, quero mudar horário, dias ou quantidade sem alterar o que já registrei.
- **Dado** doses registradas às 08:00, **quando** mudo o horário para 09:00, **então** os dias anteriores continuam mostrando 08:00, com os mesmos registros.
- **Dado** que a mudança criaria mais uma dose hoje, **quando** já registrei uma dose desse remédio hoje, **então** o app mostra qual seria o primeiro lembrete e pede que eu escolha "A partir de agora" ou "A partir de amanhã". Nenhuma opção vem marcada.
- **Dado** que retirei um horário com dose já registrada, **quando** abro o Histórico, **então** o registro continua lá.

**RF-16 — Corrigir nome ou observação.**
- **Dado** que corrigi o nome, **quando** abro o Histórico, **então** as doses antigas mantêm o nome que tinham, e as novas usam o nome corrigido.
- **Dado** que abri o remédio A e depois o B, **quando** edito o B, **então** vejo os dados do B, e salvar não altera o A.

**RF-17 — Encerrar e retomar o uso.** Como pessoa usuária, quero parar de receber lembretes de um remédio sem perder o histórico.
- **Dado** que encerrei o uso, **quando** o próximo horário chega, **então** não há lembrete nem dose prevista, e o histórico permanece.
- **Dado** que retomei depois de dez dias, **quando** abro o Histórico, **então** esses dez dias não aparecem como "sem registro".

**RF-18 — Apagar um remédio e o seu histórico.**
- **Dado** um remédio com histórico, **quando** peço para apagar, **então** o app diz quantos registros serão apagados, oferece "Encerrar uso" como alternativa e exige confirmação.
- **Dado** que não foi possível contar os registros, **quando** peço para apagar, **então** o app diz que todo o histórico do remédio será apagado, sem inventar um número.
- **Dado** que a exclusão parou no meio, **quando** abro o app de novo, **então** ela continua, e o remédio não volta a aparecer.
- **Dado** que estou sem internet, **quando** peço para apagar, **então** o app diz que é preciso conexão, e nada é apagado.
- **Dado** que outro aparelho tinha uma dose desse remédio por enviar, **quando** ele volta à internet, **então** ela é recusada, e o app explica.

### 3.3 Hoje e registro

**RF-20 — Ver as doses de hoje.** Como pessoa usuária, quero abrir o app e ver o que já registrei e o que vem depois.
- **Dado** o app aberto, **quando** vejo a tela Hoje, **então** as doses estão agrupadas por horário, com a situação em texto: "Tomada às 08:10", "Pulada", "Sem registro" ou "Prevista".
- **Dado** que há doses de ontem sem registro, **quando** abro Hoje, **então** uma linha diz quantas e leva ao dia no Histórico.
- **Dado** que passa da meia-noite com o app aberto, **quando** olho a tela, **então** ela já mostra o novo dia.

**RF-21 — Registrar como tomada.** Como pessoa usuária, quero registrar com um toque.
- **Dado** que estou a até 30 minutos do horário, antes ou depois, **quando** toco em "Tomei", **então** a dose fica registrada com a hora atual, sem outra pergunta.
- **Dado** que se passaram mais de 30 minutos, **quando** toco em "Tomei", **então** o app pergunta "Quando você tomou?": "No horário (08:00)", "Agora (10:12)" ou "Outro horário".
- **Dado** que faltam mais de 30 minutos, **quando** toco em "Tomei", **então** o app confirma o remédio e o horário previsto antes de registrar.
- **Dado** que a diferença é de 15 minutos ou mais, **quando** vejo o registro, **então** ele diz "2 h 12 min depois do horário", sem cor de alerta.
- **Dado** que toquei duas vezes, **quando** olho o Histórico, **então** há um só registro.

**RF-22 — Registrar como pulada.**
- **Dado** uma dose prevista, **quando** toco em "Pular", **então** ela fica como "Pulada". O app não pergunta o motivo; há a observação opcional.

**RF-23 — "Tomei todos".** Como pessoa usuária, quero registrar de uma vez os remédios do mesmo horário.
- **Dado** três doses às 08:00, uma já pulada, **quando** toco em "Tomei todos", **então** só as duas sem registro ficam como tomadas.
- **Dado** que se passaram mais de 30 minutos do horário, **quando** toco em "Tomei todos", **então** o app pergunta uma vez quando foi e usa a resposta em todas.
- **Dado** que uma delas foi recusada pelo servidor, **quando** isso acontece, **então** as outras continuam registradas, e o app diz qual falhou.

**RF-24 — Desfazer e corrigir.**
- **Dado** que acabei de registrar, **quando** toco em "Desfazer", **então** a dose volta à situação anterior.
- **Dado** um registro antigo, **quando** o abro, **então** posso trocar entre tomada e pulada, corrigir a hora, escrever uma observação ou apagar o registro.
- **Dado** uma hora no futuro, **quando** tento salvar, **então** o app recusa e explica.

**RF-25 — Registrar um remédio "se necessário".**
- **Dado** que já registrei hoje, **quando** olho o remédio, **então** vejo "Último registro: hoje às 10:02", só como informação.
- **Dado** que toco em "Registrar", **quando** o registro é feito, **então** ele usa a hora atual e pode ser desfeito.

**RF-26 — Registrar sem internet.**
- **Dado** que estou sem internet, **quando** toco em "Tomei", **então** a dose aparece registrada na hora, como "Pendente de sincronização".
- **Dado** que fechei o app antes de a rede voltar, **quando** o reabro, ainda sem rede, **então** meus remédios, a agenda e a dose pendente aparecem.
- **Dado** que a rede voltou, **quando** o envio termina, **então** há exatamente um registro no servidor.
- **Dado** que a mesma dose foi registrada em outro aparelho antes, **quando** a minha chega, **então** vale a que já estava no servidor, e o app mostra o que ficou se for diferente do que eu informei.

### 3.4 Lembretes (Android)

**RF-30 — Ligar os lembretes.**
- **Dado** que salvei o primeiro remédio com horário, **quando** volto à lista, **então** o app oferece ligar os lembretes neste aparelho. A permissão do Android só é pedida depois do meu toque.
- **Dado** que toquei em "Agora não", **quando** uso o app depois, **então** o convite não volta, e a opção está em Ajustes.

**RF-31 — Receber um aviso por horário.**
- **Dado** dois ou mais remédios às 08:00, **quando** chega a hora, **então** recebo **um só** aviso, com todos eles.
- **Dado** que não abro o app há semanas, **quando** chega o horário de um remédio de uso contínuo sem exceções pendentes, **então** o aviso continua tocando.
- **Dado** um horário com remédio que tem início ou fim, ou com exceção pendente, **quando** o app não é aberto por muito tempo, **então** os avisos daquele horário vão até o limite do plano (de 16 a 60 dias), e o último pede para abrir o app.

**RF-32 — Abrir pela notificação.**
- **Dado** o aviso das 08:00, **quando** toco nele, **então** o app abre nas doses das 08:00 daquele dia, com "Tomei" em cada uma e "Tomei todos" se houver mais de uma.
- **Dado** que toquei no dia seguinte em um aviso de ontem, **quando** o app abre, **então** mostra as doses de **ontem**, com a data visível.
- **Dado** que o aviso é de outra conta, **quando** toco nele, **então** nenhum dado é mostrado.

**RF-33 — Adiar 15 minutos.**
- **Dado** o aviso na tela, com o app aberto ou fechado, **quando** toco em "Lembrar em 15 min", **então** ele some e volta 15 minutos depois. Posso repetir.
- **Dado** que adiei, **quando** registro todas as doses daquele horário, **então** o aviso adiado não toca.

**RF-34 — Não avisar do que já registrei.**
- **Dado** que registrei às 07:40 a única dose das 08:00, **quando** dá 08:00, **então** não recebo aviso.
- **Dado** que registrei só um dos dois remédios das 08:00, **quando** dá 08:00, **então** o aviso cita só o que falta.
- **Dado** que apaguei o registro antes das 08:00, **quando** dá 08:00, **então** o aviso toca.
- **Dado** um aviso na barra, **quando** registro as doses dele pelo app, **então** ele some da barra.

**RF-35 — Escolher se o nome aparece.**
- **Dado** a opção "Mostrar os remédios na notificação" ligada, que é o padrão, **quando** o aviso chega, **então** ele traz nome e quantidade.
- **Dado** a opção desligada, **quando** o aviso chega, **então** ele diz só "Hora do remédio" e o horário.
- O convite do RF-30 mostra essa escolha antes de ligar os lembretes.

**RF-36 — Saber quando os avisos podem falhar.**
- **Dado** que o Android bloqueia as notificações do app, **quando** abro Hoje, **então** vejo que os lembretes não vão tocar e um botão que leva à permissão.
- **Dado** que falta a permissão de alarmes, **quando** abro Ajustes, **então** vejo que os avisos podem atrasar e um botão para permitir. O app funciona sem ela.
- **Dado** que dei a permissão, **quando** volto ao app, **então** o aviso some e os lembretes são reagendados.

**RF-37 — Sobreviver ao aparelho.**
- **Dado** que reiniciei o celular ou atualizei o app, **quando** chega o próximo horário, **então** o aviso toca sem eu abrir o app.
- **Dado** que o celular mudou de fuso com o app fechado, **quando** dá 08:00 no novo fuso, **então** o aviso das 08:00 toca.

**RF-38 — Web sem lembretes.**
- **Dado** que uso a Web, **quando** abro Ajustes ou a apresentação, **então** está escrito que os lembretes são do app Android, sem controles que não funcionam.
- **Dado** que mudei ou encerrei um remédio na Web, **quando** salvo, **então** a tela diz que o celular só atualiza os lembretes quando o app for aberto nele.

### 3.5 Histórico e exportação

**RF-40 — Consultar o histórico.**
- **Dado** doses de vários dias, **quando** abro o Histórico, **então** elas estão por dia, do mais recente para o mais antigo, com a situação em texto e o ano quando não for o atual.
- **Dado** um histórico longo, **quando** desço a tela, **então** as partes mais antigas são carregadas aos poucos.
- **Dado** que o servidor não respondeu, **quando** abro o Histórico, **então** a tela diz que a lista pode estar incompleta. "Nenhum registro" só aparece quando isso foi confirmado.

**RF-41 — Filtrar por remédio.**
- **Dado** o filtro de um remédio, em uso ou encerrado, **quando** o aplico, **então** vejo só as doses dele.

**RF-42 — Exportar CSV.**
- **Dado** 7 dias, 30 dias, tudo ou um período, **quando** exporto, **então** recebo um arquivo com uma linha por dose tomada, pulada ou sem registro, que abre no Excel em português.
- **Dado** um período personalizado, **quando** exporto, **então** o primeiro e o último dia vêm completos.
- **Dado** que falta dado do servidor ou há registro ilegível, **quando** exporto, **então** o app avisa **antes** de gerar o arquivo.
- **Dado** o Android, **quando** compartilho, **então** a cópia temporária é apagada depois.

### 3.6 Ajustes

**RF-50 —** Tema (automático, claro, escuro), lembretes, nome na notificação, exportação, política de privacidade, aviso "Não substitui o médico ou o farmacêutico", rever a apresentação, conta em uso, sair e excluir a conta.

## 4. Segurança do paciente

O app **lembra** e **registra**. Ele não orienta.

### 4.1 Regras

| ID | Regra | Como se confere |
|---|---|---|
| SEG-01 | Nome, quantidade e horário são sempre digitados ou escolhidos pela pessoa. Sem base de medicamentos, sugestão ou preenchimento automático | Revisão da tela e teste do cadastro vazio |
| SEG-02 | Dose passada sem registro é "Sem registro". O app não afirma que ela não foi tomada | Teste de textos proibidos |
| SEG-03 | O app não diz se a dose deve ser tomada depois, pulada ou dobrada. Ao registrar com atraso, só pergunta **quando** foi tomada | Teste de textos; RF-21 |
| SEG-04 | Texto fixo e discreto na tela que mostra uma dose passada sem registro: "Em dúvida sobre uma dose sem registro? Fale com seu médico ou farmacêutico, ou veja a bula." | Teste da tela |
| SEG-05 | Sem linguagem de alarme, culpa ou prêmio: nada de "atenção", "perigo", "você esqueceu", sequência de dias ou nota | Teste de textos proibidos |
| SEG-06 | "Se necessário" mostra o último registro só como informação, sem dizer se já pode tomar de novo | RF-25 |
| SEG-07 | O app nunca mostra nem agenda uma dose de um remédio encerrado ou fora do período | Testes do domínio e do plano de avisos |
| SEG-08 | A situação de uma dose nunca é adivinhada: carregando, incompleto e "sem registro" são estados diferentes. Vale também se a internet cair com o app aberto | RF-20 e RF-40 com o servidor mudo |
| SEG-09 | A apresentação e Ajustes dizem que um aviso pode atrasar ou não tocar, e que o app não deve ser o único controle de um remédio de horário rigoroso | Teste das telas |
| SEG-10 | Se o fuso mudar, o app informa que segue a hora do celular e remete ao médico ou ao farmacêutico em caso de dúvida sobre os intervalos | B-03 |
| SEG-11 | O histórico não vira percentual de adesão, nota ou meta | Fora do escopo; revisão |

**Textos proibidos no app** (teste automático): "esqueceu", "esquecida", "perdeu a dose", "tome agora", "dobre", "compense", "dose máxima", "seguro tomar", "atenção", "perigo", "alerta".

### 4.2 Fora do escopo por segurança

Só entrariam com nova spec, revisão de profissional de saúde e análise regulatória:

- cálculo, sugestão ou ajuste de dose;
- interação entre remédios, alergia, contraindicação ou duplicidade;
- intervalo mínimo ou dose máxima, inclusive bloqueio em "se necessário";
- o que fazer com dose não tomada;
- leitura de receita ou caixa por fotografia, e registro por voz;
- alerta a terceiros e qualquer uso em emergência;
- interpretação do histórico ou de sintomas.

**Regulação:** a busca feita em 28/12/2026 indicou que a Anvisa trata cálculo de dose como software a regularizar e que um app com lembretes de remédio não foi considerado dispositivo médico. As páginas não puderam ser abertas por inteiro. A conferência está em aberto (A-05).

## 5. Bordas

| ID | Situação | Comportamento esperado | Requisitos |
|---|---|---|---|
| B-01 | **Horário que não existe** (relógio adianta; dose às 02:30) | Um aviso só, logo depois do salto (03:30). A dose continua identificada como 02:30 | RF-31 |
| B-02 | **Horário que se repete** (relógio atrasa; dose às 01:30) | Um aviso e uma dose prevista só. Vale qualquer uma das duas ocorrências | RF-31 |
| B-03 | **Viagem com mudança de fuso** | Avisos na hora local nova. Registros antigos não mudam de dia. O app mostra uma vez o texto da SEG-10 | RF-37 |
| B-04 | **Virada de dia** | Dose das 23:50 registrada às 00:10 pertence ao dia anterior. Tela, contagem e exportação trocam de dia à meia-noite | RF-20, RF-21 |
| B-05 | **Aparelho reiniciado** | A agenda é restaurada sem abrir o app | RF-37 |
| B-06 | **Celular desligado na hora do aviso** | O aviso não toca atrasado. Ao abrir, a dose aparece "Sem registro" em Hoje | RF-20 |
| B-07 | **Aviso dispensado ou não visto** | A dose aparece "Sem registro" e pode ser registrada com a hora certa | RF-21 |
| B-08 | **App forçado a parar** pelas configurações do Android | Os avisos param até o app ser aberto. Ao abrir, são reagendados. Ajustes explica esse limite | RF-36 |
| B-09 | **Permissão de alarmes retirada** | Os alarmes exatos são apagados pelo Android. Ao abrir, o app reagenda como inexatos e avisa | RF-36 |
| B-10 | **Dose registrada sem internet** | Fica pendente, sobrevive ao fechamento e sobe uma vez | RF-26 |
| B-11 | **Mesma dose em dois aparelhos** | Um registro só; vale o primeiro que chegou ao servidor | RF-26 |
| B-12 | **Dois ou mais remédios no mesmo horário** | Um aviso só; registro individual ou "Tomei todos" | RF-23, RF-31 |
| B-13 | **Agenda mudada com doses já registradas** | O passado não muda | RF-15 |
| B-14 | **Agenda mudada depois de tomar a dose do dia** | O app pede a escolha entre agora e amanhã | RF-15 |
| B-15 | **Remédio com histórico apagado** | Confirmação com a quantidade, opção de encerrar e retomada se for interrompido | RF-18 |
| B-16 | **Conta excluída** com aviso na barra, adiado ou agendado | Todos somem | RF-04 |
| B-17 | **Conta excluída** com registro pendente em outro aparelho | Recusado pelas rules | RF-04 |
| B-18 | **Último dia do tratamento** | As doses desse dia aparecem e avisam; no dia seguinte, não | RF-13 |
| B-19 | **Relógio do celular errado** | A hora do registro vem do celular, com tolerância de 5 minutos no futuro. `createdAt` é do servidor e permite achar a diferença | RF-24 |
| B-20 | **Remédios com nomes parecidos** | Nome e quantidade sempre juntos e nunca cortados na tela de registro | RF-20 |
| B-21 | **Viagem para oeste depois de registrar** (o relógio volta e 08:00 se repete) | A dose já registrada continua registrada. Não há novo aviso, mesmo sem abrir o app, se o registro já está neste aparelho. Se foi feito em outro, pode haver um, e a tela mostra "Tomada" | RF-34, RF-37 |

## 6. Requisitos não funcionais

| ID | Requisito | Conferência |
|---|---|---|
| RNF-01 | Acessibilidade da constituição §7 em todas as telas | Testes de contraste, papéis e alvos; TalkBack em aparelho |
| RNF-02 | Funciona com 360 dp de largura, letra no máximo, zoom de 200%, celular deitado e teclado aberto | e2e da Web e do Android |
| RNF-03 | Com o servidor mudo, o app abre em até 10 s com os dados do aparelho | e2e com o servidor mudo |
| RNF-04 | Nenhum dado de saúde em log ou serviço externo | Teste do logger; e2e sem requisição externa |
| RNF-05 | Isolamento entre contas | Testes das rules |
| RNF-06 | Uso normal de um usuário bem abaixo da cota diária do Spark | Contagem medida em T-705 |
| RNF-07 | Salvar uma dose com um ano de histórico não trava a tela por mais de 0,5 s no emulador | Teste do Android com 2.912 doses (T-803, DEC-73) |
| RNF-08 | Android 10 ou mais novo conferido no emulador; Web no Chromium | CI |
| RNF-09 | O nome do app muda em um só lugar | Teste que procura o nome escrito à mão |

## 7. Fora do MVP

| Item | Motivo |
|---|---|
| Botão "Tomei" na própria notificação | Precisa gravar com o app fechado; depende de prova em aparelho (fase 9) |
| PDF | Custo alto no Aferi, com módulo Android próprio (D-083) |
| Estoque | Exige conta por unidade e conciliação entre aparelhos |
| Dependentes e cuidador | Muda as rules e o consentimento |
| Intervalos que não dividem o dia, dias alternados, mensal | Precisam de outro cálculo de agenda |
| Quantidade diferente por horário | Contorno: cadastrar duas vezes, com quantidades diferentes (DEC-28) |
| Segundo aviso automático | O botão de adiar cobre o caso principal |
| iOS, push e lembretes na Web | Custo e plano Spark |
| Voz, fotografia e OCR | Experimentos do Aferi que não devem ser trazidos |

## 8. Critério de aceite do MVP

1. Todos os RF, SEG e bordas têm teste automático ou passo no roteiro de aparelho, com resultado registrado.
2. O autor usou o APK por 14 dias seguidos com remédios reais ou simulados, sem dose perdida ou em dobro.
3. Nesse período, cada aviso que faltou ou atrasou mais de 15 minutos foi anotado e explicado ou virou pendência.
4. A exclusão de conta foi conferida no projeto de teste e em aparelho.
