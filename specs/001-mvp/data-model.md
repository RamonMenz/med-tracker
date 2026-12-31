# Modelo de dados — 001 MVP

Complementa o [plano](./plan.md). Os requisitos citados (RF, SEG, RNF) estão na [spec](./spec.md).

Os caminhos com `bp-tracker/` são arquivos do Aferi que serviram de base.

## 1. Visão geral

```
users/{uid}                         perfil: só datas e consentimento
  ├─ medications/{medicationId}     remédio: nome e observação
  ├─ schedules/{scheduleId}         versão da agenda de um remédio (só cria, nunca edita)
  └─ doses/{doseId}                 dose REGISTRADA (tomada ou pulada)

accountDeletions/{uid}              marcador vazio e permanente de exclusão de conta
```

**A dose prevista não é gravada.** Ela é calculada a partir da agenda. No banco só existe o que a pessoa registrou. É o mesmo princípio da categoria de pressão no Aferi, que é derivada e nunca persistida (`bp-tracker/src/types/models.ts`).

| Conceito | Onde fica | Exemplo |
|---|---|---|
| Remédio | `medications` | "Remédio A" |
| Agenda | `schedules`, uma versão por mudança | "1 comprimido, todos os dias, 08:00 e 20:00, a partir de 28/12" |
| Dose prevista | Calculada, não gravada | "Remédio A, 28/12, 08:00" |
| Dose registrada | `doses` | "tomada às 08:10" |
| Sem registro | Calculada: prevista, já passou e não há registro | — |

## 2. Decisões do modelo

### 2.1 A agenda é uma sequência de versões que não mudam

Mudar horário, quantidade ou dias **cria uma versão nova**. Encerrar o uso cria uma versão `stopped`. Retomar cria outra.

- **Por quê:** se a agenda fosse editada no lugar, trocar 08:00 por 09:00 faria todos os dias passados parecerem "sem registro" às 09:00.
- **Como se escolhe a versão que vale num horário:** entre as versões do remédio cujo `effectiveFrom` é anterior ou igual ao horário, vale a de `createdAt` mais recente. Se duas empatarem, o `id` desempata, para o resultado ser o mesmo em qualquer aparelho.
- **Ganho offline:** cada mudança de agenda é uma escrita só. A cópia local (`bp-tracker/src/features/readings/reading-outbox.ts`) guarda uma escrita por documento, e isso continua valendo.
- **Limite aceito:** com dois aparelhos, vale a mudança que chegar por último ao servidor, mesmo que tenha sido feita antes. O Aferi tem o mesmo limite (Q-069).

### 2.2 O identificador da dose é calculado

`doseId = {medicationId}_{day}_{slotTime}`, por exemplo `Ab12_2026-12-28_08:00`. As rules conferem o formato.

- Dois toques, dois aparelhos ou um reenvio chegam ao **mesmo documento**. Não há dose em dobro.
- A segunda criação é recusada pelas rules, porque mudaria `createdAt`. O app então lê o servidor e mostra o registro que já estava lá, como o Aferi passou a fazer (E-203).
- Dose "se necessário" não tem horário previsto e usa um ID gerado antes do primeiro envio, repetido no reenvio.

### 2.3 O dia e o horário previstos são texto local

`day` e `slotTime` guardam a hora do relógio de parede (`2026-12-28`, `08:00`), e não um instante. Assim, viajar não muda a identidade de uma dose passada. O instante calculado no momento do registro fica em `scheduledFor`, e o fuso, em `timeZone`.

### 2.4 A dose guarda o nome e a quantidade do momento

`medicationName` e `doseLabel` são copiados para o registro. Corrigir o nome do remédio depois não reescreve o passado.

### 2.5 O perfil guarda o mínimo

O Aferi grava nome, e-mail, foto e fuso em `users/{uid}` (`bp-tracker/firestore.rules`). Aqui eles **não** são gravados: o Firebase Auth já os tem, e o fuso só servia ao push do servidor. É a minimização que a LGPD pede.

### 2.6 Lembretes ligados e nome na notificação são preferências do aparelho

Ficam no armazenamento local, não no Firestore. O lembrete é local, e a permissão do Android também é por aparelho. No Aferi, guardar isso na conta exigiu tratar envio pendente, recusa e cópia local (`bp-tracker/src/features/reminders/useReminderSettings.tsx`, D-054, E-180).

## 3. Documentos

`Date` abaixo é o tipo no domínio. No Firestore, é `Timestamp`, convertido no schema Zod, como em `bp-tracker/src/features/readings/reading.schema.ts`.

### 3.1 `users/{uid}`

| Campo | Tipo | Regra |
|---|---|---|
| `createdAt`, `updatedAt` | `Date` | Hora do servidor |
| `privacyConsent` | `{ version, acceptedAt }`, opcional | Ausente até o aceite; `acceptedAt` é a hora do servidor |

### 3.2 `medications/{medicationId}`

| Campo | Tipo | Regra |
|---|---|---|
| `name` | texto | 1 a 80 letras, digitado pela pessoa |
| `note` | texto ou `null` | Até 280 letras |
| `status` | `active` ou `deleting` | `deleting` recusa agenda e dose novas e não volta a `active` |
| `createdAt`, `updatedAt` | `Date` | Hora do servidor |

"Em uso" e "encerrado" não são campos: vêm da versão atual da agenda.

### 3.3 `schedules/{scheduleId}`

| Campo | Tipo | Regra |
|---|---|---|
| `medicationId` | texto | Remédio existente e `active` |
| `kind` | `fixed`, `interval`, `asNeeded`, `stopped` | — |
| `doseLabel` | texto | 1 a 60 letras, livre ("1 comprimido") |
| `times` | lista de `HH:mm` | 1 a 12, sem repetição; vazia em `asNeeded` e `stopped` |
| `weekdays` | lista de 1 a 7, ou `null` | 1 é domingo; `null` é todos os dias; só em `fixed` |
| `intervalHours` | 4, 6, 8, 12 ou `null` | Só em `interval`; `times.length × intervalHours = 24` |
| `effectiveFrom` | `AAAA-MM-DDTHH:mm` | Hora local a partir da qual a versão vale |
| `endDate` | `AAAA-MM-DD` ou `null` | Último dia, inclusive; `null` é uso contínuo |
| `createdAt` | `Date` | Hora do servidor |

`times` é a fonte dos horários também em `interval`; `intervalHours` só serve para mostrar "a cada 8 horas".

### 3.4 `doses/{doseId}`

| Campo | Tipo | Regra |
|---|---|---|
| `medicationId` | texto | Não muda |
| `medicationName`, `doseLabel` | texto | Cópia do momento; não mudam |
| `day` | `AAAA-MM-DD` | Dia previsto; em "se necessário", o dia local de `takenAt` |
| `slotTime` | `HH:mm` ou `null` | `null` em "se necessário" |
| `scheduledFor` | `Date` ou `null` | Instante previsto; `null` em "se necessário" |
| `status` | `taken` ou `skipped` | "Se necessário" só aceita `taken` |
| `takenAt` | `Date` ou `null` | Obrigatório em `taken`, no máximo 5 min à frente do servidor; `null` em `skipped` |
| `timeZone` | texto | Fuso IANA do aparelho no registro |
| `note` | texto ou `null` | Até 280 letras |
| `createdAt`, `updatedAt` | `Date` | Hora do servidor |

### 3.5 Só no aparelho

| Dado | Quando existe | Apagado ao |
|---|---|---|
| Gravações não confirmadas (Android) | Até o servidor confirmar | Confirmar, sair ou excluir a conta |
| Cópia da agenda e das doses já vistas (Android) | Sempre | Sair ou excluir a conta |
| Resposta ao convite dos lembretes, nome na notificação | Da primeira resposta em diante | Sair ou excluir a conta |
| Último fuso de que a pessoa sabe | Da primeira abertura em diante | Sair ou excluir a conta |
| Conta e versão da política aceita, depois de o servidor confirmar | Do aceite em diante. Sem ela, o app não abriria sem internet | Sair ou excluir a conta |
| Tema e "apresentação já vista" | Sempre | Não são dados da conta |

No Android, o SDK JavaScript do Firestore guarda o cache **só em memória** (D-048, E-180). Sem a cópia, tocar num lembrete sem internet abriria uma tela vazia. O backup do Android fica desligado (`allowBackup: false`, `bp-tracker/app.config.ts`), e a cópia de um celular para outro não leva nada (`tools/with-private-data.js`).

## 4. Schemas Zod

Um schema por documento, junto da feature. Todo dado lido passa por ele antes de virar tipo do domínio.

| Documento | Arquivo |
|---|---|
| Perfil e aceite | `src/features/privacy/user-profile.schema.ts` |
| Remédio | `src/features/medications/medication.schema.ts` |
| Agenda | `src/features/medications/schedule.schema.ts` |
| Dose | `src/features/doses/dose.schema.ts` |
| Campos em comum | `src/lib/schema-fields.ts` |

Cada um tem duas funções:

- **Gravar (`parse…Input`):** aceita e recusa o mesmo que as rules, inclusive campo a mais. Uma tabela única de casos, `test-utils/document-cases.ts`, passa pelos dois.
- **Ler (`parse…`):** confere o formato, mas ignora campo desconhecido, que uma versão mais nova do app pode ter gravado. Também não recusa dose com hora no futuro: com o relógio deste aparelho atrasado, isso esconderia uma dose registrada em outro.

Regras que valem para todos:

- A leitura usa `data({ serverTimestamps: 'estimate' })`. Sem isso, `createdAt` é `null` até o servidor confirmar, e o registro offline some da tela (E-121).
- Documento que não passa no schema é ignorado, **contado e avisado** na tela. O log leva só o escopo e o `uid`.
- `docId`, `day` e `scheduledFor` são montados por uma função única em `src/domain/`, usada pelo app e pelos testes.

## 5. Caminhos

Tudo em `src/lib/firestore-paths.ts`, como no Aferi. Nenhum outro arquivo monta caminho com texto.

`userDocPath` · `accountDeletionDocPath` · `medicationsCollectionPath` · `medicationDocPath` · `schedulesCollectionPath` · `scheduleDocPath` · `dosesCollectionPath` · `doseDocPath`

## 6. Consultas e índices

| Consulta | Uso | Índice |
|---|---|---|
| `medications` inteira | Todas as telas | Automático |
| `schedules` inteira | Cálculo das doses previstas | Automático |
| `doses` com `day >= hoje − 2` | Hoje e lembretes; janela curta por causa da cota | Automático |
| `doses` por período de `day`, em partes de 30 dias | Histórico e CSV | Automático |
| `doses` de um `day` só, ou uma só pelo identificador | Tela de um dia antigo e correção de um registro antigo | Automático |
| `doses` com `medicationId ==`, período de `day` em partes de 30 dias e `day` decrescente | Histórico de um remédio | **Composto** |
| `schedules` e `doses` com `medicationId ==` | Apagar um remédio | Automático |

O índice composto está em [`firestore.indexes.json`](../../firestore.indexes.json).

O emulador não acusa índice composto faltando. Um teste compara a consulta com o arquivo do índice, mas não substitui o servidor de verdade. A consulta por remédio foi conferida no projeto Firebase de teste em 31/12/2026 (T-704). O projeto de produção precisa do mesmo índice.

## 7. Security Rules

Partem de `bp-tracker/firestore.rules`: provedor único do Google, isolamento por `uid`, `hasOnly`, hora do servidor e marcador de exclusão. O texto fica só em [`firestore.rules`](../../firestore.rules), para não haver duas versões.

Pontos que não são óbvios:

- **Exclusão da conta:** depois do marcador `accountDeletions/{uid}`, nenhuma escrita atrasada recria dados.
- **Remédio:** agenda e dose só entram para remédio existente e `active`. O remédio e a primeira agenda podem ir no mesmo lote.
- **Agenda:** não aceita alteração. Mudar é criar outra versão.
- **Horários da agenda:** as rules não percorrem listas. Elas juntam os horários com vírgula e conferem o formato **e o tamanho** do texto. Sem o tamanho, `["08:00,09:00"]` passaria como um horário só; o defeito estava na proposta original e apareceu na T-201.
- **Dose:** o identificador precisa corresponder ao remédio, ao dia e ao horário. Depois de criada, só mudam situação, hora e observação; em "se necessário", também o dia.
- **Limites de texto:** um emoji conta como duas letras, visto no emulador. O Zod contaria uma; por isso os schemas usam `requiredText`, de `src/lib/schema-fields.ts`, e não `max`.

**O que as rules não conferem, de propósito:** a quantidade de remédios por conta, se o horário da dose existia na agenda e se o fuso é real. São validações do app. As rules protegem o isolamento e o formato.

**Custo:** criar ou alterar uma dose lê o marcador de exclusão e o remédio. Essas leituras contam na cota do Spark (50 mil leituras e 20 mil escritas por dia).

## 8. Casos das rules que viram teste

Base: `bp-tracker/tests/firestore.rules.test.ts`. Rodam com `npm run test:rules` e no CI, a cada PR:

- `tests/firestore.rules.test.ts`: quem pode fazer o quê, e o que pode mudar.
- `tests/document-contract.rules.test.ts`: o formato de cada campo, com a mesma tabela dos schemas (seção 4). Cobre RP-02, RN-06 e RN-09 a RN-13, e a criação em RP-03, RN-04 e RN-19.

**Conferido em 28/12/2026, na T-202:** cada condição das rules foi trocada, uma por vez, e os testes rodaram de novo. Das 156 trocas, 139 fazem algum teste falhar. As outras 17 são travas em dobro, como `hasAll` e a checagem do tipo: sem elas, outra condição recusa o mesmo dado. Nem tirando as 17 juntas um caso proibido passou. Elas ficam porque deixam a intenção escrita.

**Devem passar**

| ID | Caso |
|---|---|
| RP-01 | Criar o remédio e a primeira versão da agenda no mesmo lote |
| RP-02 | Criar agenda dos quatro tipos, com e sem data de fim |
| RP-03 | Registrar dose tomada, pulada e "se necessário" |
| RP-04 | Mudar `taken` para `skipped`, corrigir `takenAt` e a observação |
| RP-05 | Mudar o dia de uma dose "se necessário" |
| RP-06 | Apagar dose, agenda e remédio próprios, inclusive depois do marcador |
| RP-07 | Aceite com a hora do servidor e atualização do perfil que não toca no aceite |

**Devem ser negados**

| ID | Caso |
|---|---|
| RN-01 | Usuário B lê, lista, cria, altera ou apaga dados de A |
| RN-02 | Sem login, ou com provedor que não é o Google |
| RN-03 | Listar `users` ou `accountDeletions` |
| RN-04 | Campo extra em qualquer documento |
| RN-05 | `createdAt`, `updatedAt` ou `acceptedAt` que não são a hora do servidor |
| RN-06 | Dose com `doseId` que não corresponde ao remédio, dia e horário |
| RN-07 | Criar de novo uma dose que já existe |
| RN-08 | Alterar remédio, dia, horário, nome ou quantidade de uma dose prevista |
| RN-09 | `taken` sem hora, `skipped` com hora, "se necessário" pulada |
| RN-10 | `takenAt` no futuro; `scheduledFor` mais de 36 h à frente |
| RN-11 | Horário inválido (`25:00`), repetido, dois num texto só, lista vazia em `fixed` ou com 13 itens |
| RN-12 | Intervalo de 5 h; intervalo de 8 h com dois horários |
| RN-13 | Dia da semana 0, 8 ou repetido; data de fim antes do início |
| RN-14 | Alterar uma versão da agenda |
| RN-15 | Agenda ou dose para remédio inexistente ou `deleting` |
| RN-16 | Voltar um remédio de `deleting` para `active` |
| RN-17 | Qualquer criação ou alteração depois do marcador de exclusão da conta |
| RN-18 | Marcador com conteúdo, apagado ou criado por outra conta |
| RN-19 | Nome vazio ou com mais de 80 letras; observação com mais de 280 |
