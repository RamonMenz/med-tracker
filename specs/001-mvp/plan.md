# Plano técnico — 001 MVP

Diz **como** cumprir a [spec](./spec.md), dentro da [constituição](../../constitution.md). Dados e rules estão no [modelo de dados](./data-model.md).

**Situação:** aprovado pelo autor em 28/12/2026 (T-001) e já no código, das fases 1 a 7; o que falta está nas [tarefas](./tasks.md). Neste documento, "verificado" quer dizer lido no código, na documentação oficial ou executado; o resto está marcado como hipótese.

## 1. Tecnologia

| Camada | Escolha | Origem no Aferi |
|---|---|---|
| App | React Native com Expo SDK 57, Expo Router e Dev Client | `bp-tracker/package.json` |
| Login | Firebase Auth, só Google | `bp-tracker/src/features/auth/` |
| Banco | Cloud Firestore, SDK JavaScript | `bp-tracker/src/services/firebase/` |
| Lembretes | `expo-notifications`, locais, e um módulo Android pequeno | `bp-tracker/native-modules/aferi-reminders/` |
| Estilo | NativeWind 4 | `bp-tracker/tailwind.config.js`, `metro.config.js` |
| Datas com fuso | Luxon | `bp-tracker/functions/src/lib/nextRun.ts`, `src/lib/report/report-period.ts` |
| Validação | Zod 4 | `bp-tracker/src/features/readings/reading.schema.ts` |
| Testes | Jest, emuladores do Firebase e Playwright | `bp-tracker/jest.config.js`, `tools/e2e-web/` |

As versões partem do `package.json` do Aferi, já provadas juntas. Atualizações de segurança são avaliadas em T-101, com `bp-tracker/docs/auditoria-dependencias-2026-12.md` como ponto de partida.

**Ficam de fora:** `functions/`, `@react-native-firebase/*`, Crashlytics, Sentry, PDF, gráfico, câmera, voz e OCR. O código aproveitado é **copiado e adaptado**, sem pacote compartilhado.

## 2. Arquitetura

```
app/                      rotas: só composição
  (auth)/sign-in  consent  onboarding  privacy
  (app)/                  (tabs)/ com Hoje | Remédios | Histórico | Ajustes (DEC-63); as outras telas abrem por cima
  slot/[day]/[time]       destino da notificação
src/
  components/ui/          peças sem domínio
  components/med/         peças do domínio: DoseRow, SlotGroup, ScheduleFields
  features/
    auth/ privacy/ onboarding/ theme/
    medications/          remédio e agenda
    doses/                hoje, registro, histórico
    reminders/            plano aplicado ao aparelho
    export/
  services/firebase/
  domain/                 agenda, ocorrências, situação da dose, plano de avisos
  lib/                    caminhos, datas, CSV, logger, textos legais, nome do app
  theme/  types/
native-modules/system-bars/   cor da faixa dos botões do Android
native-modules/med-reminders/
```

A pasta `src/store/` (Zustand), citada no `CLAUDE.md` do Aferi, não existe no código dele e não é criada aqui. O estado de tela usa hooks e contexto.

### 2.1 Domínio puro

| Função | Entrada → saída |
|---|---|
| `scheduleInForce` | versões da agenda, dia e horário → versão que vale |
| `expectedDoses` | versões, dia, fuso → doses previstas do dia |
| `doseState` | dose prevista, registro, agora, dados completos? → tomada, pulada, sem registro, prevista ou desconhecida |
| `intervalTimes` | primeiro horário, intervalo → horários |
| `planReminders` | agenda, registros, agora, fuso, limite → lista de avisos |

Nenhuma lê o relógio ou o fuso por conta própria. Isso permite testar viagem, horário de verão e virada de dia sem aparelho.

### 2.2 Abertura do app

Ordem herdada de `bp-tracker/app/_layout.tsx`: tema → sessão → retomada de exclusão → lembretes → consentimento → apresentação → abas. Nenhum link pula o consentimento (`bp-tracker/src/features/privacy/useConsentGate.ts`). Aqui, quem decide a tela é `src/features/entry/useEntry.ts`, e o `Stack.Protected` do Expo Router barra as outras.

### 2.3 Escrita e falta de rede

1. No Android, a gravação vai primeiro para o aparelho e depois para o SDK do Firestore. A tela muda na hora.
2. O servidor confirma, e ela sai do aparelho.
3. Se o app fechar antes, ou a pessoa perder o acesso e voltar à conta, tudo é reenviado **na ordem em que foi feito** e com o **mesmo identificador** (DEC-36). As rules exigem o remédio antes da agenda e da dose, e essa já é a ordem natural.
4. Se o servidor recusar, o app lê o que há lá antes de dizer que falhou (E-203, DEC-37).
5. O que o servidor confirmou também fica copiado no Android, para a agenda aparecer ao abrir sem internet. Quando o servidor responde, vale só o que ele disser.
6. As gravações da mesma dose vão uma por vez (DEC-47). Enquanto uma espera, o SDK não sabe dela: quem a mostra na tela é `pendingDoses`.

Está em `src/features/offline/` (`unsent-writes.ts`, `confirmed-copy.ts`, `listen-to-collection.ts`). Na Web, o próprio SDK guarda tudo no navegador.

Base: `bp-tracker/src/features/readings/reading-outbox.ts`, `useResumeInterruptedWrites.ts` e `history-copy.repo.ts`. Além da fila por gravação, muda a cópia: o Aferi a devolve ao SDK com `loadBundle`; aqui, o repositório a junta ao que o SDK tem, porque são poucos documentos. Os testes simulam o app fechando em qualquer ponto, como `bp-tracker/tests/offline-resume.rules.test.ts` e `random-use.rules.test.ts`.

**Limites aceitos:**

- Uma mudança enviada com atraso vale sobre outra feita nesse meio-tempo em outro aparelho, como no Aferi (Q-069).
- Se o app fechar depois de o servidor gravar um cadastro e antes de a resposta chegar, e outro aparelho apagar esse remédio antes da próxima abertura, o reenvio o cria de novo.
- Se o app Android fechar logo depois de o servidor aceitar a marca, antes de a lista do aparelho saber, e abrir sem internet, o remédio ainda aparece até a conexão voltar.
- Se o app Android fechar depois de o servidor aceitar uma correção ou um "Desfazer" e antes de a resposta chegar, e outro aparelho registrar a mesma dose antes da próxima abertura, o reenvio vale sobre esse registro.
- Na Web, a DEC-47 não vale: o que esperasse se perderia ao fechar a página. Corrigir ou desfazer sem internet vale sobre o registro que outro aparelho fez nesse meio-tempo.
- Na Web, uma gravação recusada depois de recarregar a página some sem aviso: o SDK não informa.

**Conferido no Firebase real (T-704), em 31/12/2026:** de 300 criações da mesma dose enviadas ao mesmo tempo por dois aparelhos, 300 tiveram uma aceita e uma recusada, e ficou no banco a aceita. Um aparelho venceu 198 vezes, e o outro, 102: os pedidos chegaram mesmo juntos. No emulador, às vezes as duas são aceitas (17 de 300 em 29/12/2026), embora as rules proíbam. Por isso o teste ao acaso faz um aparelho enviar por vez. A conferência é a de [`tools/firebase-check`](../../tools/firebase-check/README.md).

Apagar um remédio e excluir a conta **exigem internet**, porque o app precisa do servidor para achar todos os registros. Sem ela, o app diz isso e não começa.

**Apagar um remédio:** marca `deleting` → apaga doses em lotes de até 500 → apaga agendas → apaga o remédio. A marca impede escrita atrasada, e a presença dela na abertura retoma a exclusão (DEC-45 e DEC-46).

**Excluir a conta:** marcador → doses, agendas, remédios, perfil → avisos locais → cópias locais → conta de acesso. É a ordem de `bp-tracker/src/features/auth/deleteAccount.ts`, com mais coleções. Cada coleção só conta como apagada depois de lida de novo no servidor e vir vazia. A identidade é conferida antes do marcador (DEC-34).

## 3. Lembretes no Android

### 3.1 Fatos que limitam o desenho

| Fato | Como foi conferido | Consequência |
|---|---|---|
| Em economia de energia, os alarmes de um app podem ficar a cerca de 15 min uns dos outros | Documentação do `AlarmManager` | **Um aviso por horário**, com todos os remédios. Horários com poucos minutos de diferença podem atrasar |
| No Android 14 ou mais novo, `SCHEDULE_EXACT_ALARM` vem negada em instalação nova; retirá-la apaga os alarmes exatos | Documentação do Android | Pedir com explicação; sem ela, agendar inexato e avisar |
| O gatilho diário e o semanal repetem para sempre e não pulam um dia | Código do `expo-notifications` 57.0.26 | Tratamento com fim precisa de avisos com data |
| O aviso com data que venceu com o celular desligado é descartado | Mesmo código | A tela Hoje mostra as doses sem registro (B-06) |
| A biblioteca refaz a agenda ao reiniciar e atualizar, mas não ao mudar o fuso | Mesmo código, e visto no emulador (3.8) | Módulo próprio |
| O receptor de fuso do Aferi só recalcula avisos que repetem; o aviso com data guarda um instante fixo | `TimeZoneReceiver.kt` e `DateTrigger` | O módulo novo precisa **recalcular** os avisos com data. Provado no emulador |
| No dia em que o relógio adianta, o gatilho diário das 02:30 toca uma vez, às 03:30, como pede B-01. **No dia seguinte, toca uma hora atrasado**, às 03:30, e depois volta às 02:30 | Emulador com Android 14, no fuso de Nova York. A mesma lógica em Java 21, no computador, tocava também às 01:30: o Android faz a conta de outro jeito | Horário inexistente nos próximos 60 dias usa avisos com data. Quem passar mais de 60 dias sem abrir o app recebe um aviso uma hora atrasado |
| O Android aceita no máximo 500 alarmes por app. O 501º é recusado com erro, e a biblioteca o guarda mesmo assim | Emulador com Android 14 e aparelho com Android 17; **sem fonte oficial** | Teto próprio de 400, mais os adiados |
| Com os 500 ocupados, o Android recusa até **trocar** um alarme que já existe: na mudança de fuso, os 501 avisos guardados falharam e ficaram na hora antiga | Mesmo teste | O teto não pode ser só do cálculo: o app confere o total antes de agendar |

### 3.2 Plano de avisos

`planReminders` agrupa as doses por horário e escolhe o tipo de aviso:

| Horário | Aviso | Se o app não for aberto |
|---|---|---|
| Só remédios de uso contínuo, sem exceção pendente | **Repetido:** diário, ou um por dia da semana quando os remédios variam | Continua |
| Algum remédio com início futuro ou data de fim | **Com data:** um por dia | Vai até o limite abaixo |
| Exceção pendente: dose já registrada antes da hora ou horário inexistente à frente | **Com data**, até a exceção passar e o app ser aberto | Vai até o limite abaixo |

**Limite dos avisos com data:** 60 dias, contando hoje, e no máximo 400 avisos somando os repetidos. Se não couber tudo, ficam os mais próximos. Com 24 horários por dia, o máximo da spec, sobram pelo menos 16 dias; com até 4 horários com data, são os 60. Conferido em teste para 1 a 24 horários com data (T-204).

**O último aviso com data de cada horário**, se ainda houver tratamento, diz "Abra o app para continuar recebendo os lembretes". É um por horário porque eles podem acabar em dias diferentes.

**Limite aceito:** um remédio cujo primeiro dia fica depois dos 60 dias só entra no plano quando o app for aberto mais perto da data.

**Por que não usar só avisos repetidos:** um tratamento encerrado continuaria tocando se o app não fosse aberto (SEG-07). **Por que não usar só avisos com data:** um remédio contínuo ficaria mudo depois do limite.

**Diferença do Aferi:** lá, o horário já atendido vira seis avisos semanais (`bp-tracker/src/lib/reminder-plan.ts`). Aqui, o conteúdo muda por dia e há data de fim, então o aviso com data resolve os três casos com uma regra só.

### 3.3 Quando refazer o plano

Ao abrir ou voltar ao app; ao mudar remédio, agenda, registro ou preferência; ao chegar mudança de outro aparelho; ao mudar a permissão; ao reiniciar, atualizar ou mudar o fuso (parte nativa).

As mudanças passam por uma fila única e são aplicadas por diferença, com identificador estável, como em `bp-tracker/src/features/reminders/localReminders.native.ts`. Se os remédios ou os registros ainda não carregaram, o plano atual é **mantido**. Lista vazia só cancela avisos quando a fonte é confiável: resposta do servidor ou cópia do aparelho (`isPartial` em `listen-to-collection.ts`).

O que a T-602 definiu (`src/features/reminders/`):

- **Ao abrir o app e quando a permissão de alarmes muda**, a parte nativa entrega de novo ao Android tudo o que a biblioteca tem guardado. A parada forçada e a retirada da permissão apagam os alarmes, e a biblioteca continua listando os avisos: comparar com a lista dela não mostraria a falta.
- **Primeiro cancela, depois agenda.** Um pedido novo interrompe o anterior, e um aviso recusado não impede os outros.
- **O aviso com data que já venceu não é cancelado:** ele pode estar para tocar. Se as doses dele têm registro, o filtro nativo o cala.
- **O adiado fica fora do plano:** é um pedido da pessoa. O texto dele acompanha o que falta registrar, e ele sai quando não falta nada.
- **O que o Android permite é lido ao abrir, ao voltar ao app e depois de cada botão** (`reminder-access.native.ts`): a permissão, as notificações do app e o canal dos lembretes. Bloqueados, os avisos continuam agendados e tocam assim que a permissão voltar.
- **Se algum aviso não puder ser agendado ou tirado, Hoje, Remédios e Ajustes dizem**, com "Tentar de novo".
- **Se a escolha guardada no aparelho não puder ser lida, os avisos ficam como estão:** é diferente de lembretes desligados.
- O cálculo do plano ficou cerca de dez vezes mais rápido (de 57 para 6 ms no computador, com dez remédios e quatro horários), porque roda a cada registro e não pode travar a tela (RNF-07).

### 3.4 Conteúdo e toque

- Título "Hora do remédio: 08:00". Com o nome ligado, uma linha por remédio, em ordem de nome: "Remédio A, 1 comprimido" e os demais, até cinco; depois, "e mais 2".
- Com o nome desligado, nem o texto **nem os dados internos** do aviso levam o nome. A biblioteca guarda esse conteúdo no armazenamento do app.
- Dados internos: dono (`uid`), horário e, se houver, o dia.
- O aviso repetido tem sempre o mesmo conteúdo e não sabe o dia. O app usa a hora de entrega: vale a ocorrência mais recente daquele horário até aquele momento. Um aviso das 23:50 entregue às 00:02 é do dia anterior.
- O toque abre `/slot/2026-12-28/0800`, com só as doses daquele horário. O dia e o horário vêm dos dados do aviso, sem passar por um link (DEC-75), e o endereço nunca leva nome de remédio. Aviso de outra conta não abre nada; sem conta aberta, o toque espera a entrada. O toque só é atendido com o app à frente: ele chega antes, e o Android pode estar para recriar a tela, que se perderia (visto no emulador). Se ela for recriada até 10 s depois de o aviso abrir, a nova o abre de novo (`recently-opened.ts`; visto no Android 10). Base: `useNotificationRedirect.native.ts` e `bp-tracker/app/record.tsx`.

### 3.5 Módulo Android `med-reminders`

Parte de `bp-tracker/native-modules/aferi-reminders/`:

| Peça | Papel | Mudança em relação ao Aferi |
|---|---|---|
| `canScheduleExactAlarms` | Diz se a permissão existe | Nenhuma |
| `ReminderNotificationsService` | "Lembrar em 15 min" com o app fechado; filtro da dose já registrada | Um adiado **por horário**, não um só; grava o dia original, porque o adiamento pode passar da meia-noite |
| `setDoneSlots` | Recebe do app os horários com todas as doses registradas | Novo. Só dia e horário, sem nome |
| `TimeZoneReceiver` | Refaz a agenda na mudança de fuso | Recalcula os avisos com data pelo dia e horário local; não mexe nos adiados. Trabalha fora da thread principal |
| `openExactAlarmSettings` | Abre a permissão "Alarmes e lembretes" já neste app | Novo. O Aferi abre a lista de todos os apps |
| `rebuild` | Entrega os avisos guardados de novo ao Android, a pedido do app (3.3) | Novo |
| Receptor de reinício e atualização | Refaz a agenda depois de ligar o celular ou atualizar o app | Novo. Substitui o da biblioteca, que manteria o instante antigo se o fuso mudasse com o celular desligado |

**Viagem para oeste:** o relógio volta. Uma dose das 08:00 já registrada pode gerar um segundo aviso às 08:00 do novo fuso se o app não for aberto antes. A prova mostrou que dá para filtrar esse aviso na parte nativa, na hora de mostrar, com o app fechado: o app grava no aparelho as doses registradas (dia e horário, sem nome) e o serviço as consulta. O filtro só conhece o que este aparelho já recebeu. Decisão DEC-29.

**Viagem para leste:** o relógio pula. Um horário que ficou para trás no salto não toca; a dose aparece "Sem registro" em Hoje, como em B-06.

### 3.6 Permissões e Play Store

| Permissão | Uso |
|---|---|
| `POST_NOTIFICATIONS` | Pedida só depois do toque no convite (RF-30). Negada duas vezes, o Android não pergunta mais, e o botão abre as configurações |
| `SCHEDULE_EXACT_ALARM` | Autorizada pela pessoa nas configurações; o app funciona sem ela |
| `RECEIVE_BOOT_COMPLETED` | Restaurar a agenda |
| `INTERNET`, `ACCESS_NETWORK_STATE` | Login e banco; a segunda vem das bibliotecas |
| `VIBRATE`, `WAKE_LOCK` | Avisos. Vêm das bibliotecas, e não há prova de que sobrem: tirá-las poria os lembretes em risco sem ganho, porque o Android as concede sem perguntar |

As outras 21 que o Expo e as bibliotecas trazem estão em `blockedPermissions`, no `app.json`: desenhar sobre outros apps, ler e gravar arquivos, o número no ícone em cada fabricante, mensagens push e a origem da instalação. O número no ícone e o push precisariam voltar se um dia o app os usasse (3.7).

`tools/check-apk-permissions.mjs` lê o APK pronto, no GitHub, e reprova se ele pedir algo fora desta tabela.

`USE_EXACT_ALARM` não é usada: a política a reserva a alarmes, timers e calendários. Os pontos de loja (declaração de saúde, política de privacidade, teste fechado) vieram de trechos de busca e precisam ser conferidos na fonte ([A-04](./decisions.md#2-decisões-em-aberto)).

### 3.7 O que mudaria com Blaze e FCM

Não faz parte do MVP. O projeto de push do Aferi está em `bp-tracker/PLAN.md` §3 e `functions/`, sem implantação.

| Assunto | Hoje, com avisos locais | Com Blaze e FCM |
|---|---|---|
| Mudança feita na Web | Chega ao celular quando o app abre | Uma mensagem poderia refazer a agenda |
| Lembrete na Web | Não existe | Possível no navegador |
| App sem abrir por meses | Vale o limite de 3.2 | O servidor continuaria enviando |
| Sem internet | **Funciona** | Não funciona |
| Dados | Ficam no aparelho e no Firestore | O texto do push não deve levar o nome do remédio |
| Custo | Zero | Exige cartão, alerta de orçamento e manutenção |

**Recomendação para o futuro:** manter o aviso local e usar o FCM só para avisar que a agenda mudou. Entrariam `functions/`, uma coleção escrita só pelo servidor, novas rules e o cálculo de horário baseado em `bp-tracker/functions/src/lib/nextRun.ts`.

### 3.8 Prova dos lembretes (T-106)

App descartável, com outro nome e outro pacote, na branch `chore/prova-lembretes` (não mesclada). Emulador com Android 14, `expo-notifications` 57.0.26, 28/12/2026. "App fechado" é o processo encerrado, conferido antes de cada passo. O relógio foi adiantado para perto de cada aviso, então **a prova não mede atraso por economia de energia** (T-605).

No aparelho: Samsung SM-S731B com Android 17, 30/12/2026, com a permissão de alarmes exatos e sem mexer no relógio. Os números vêm do diário que o app de prova compartilha.

| Item | Emulador | Aparelho |
|---|---|---|
| (a) Fuso com o app fechado | Uma hora para leste: o aviso com data e o diário foram refeitos e tocaram na hora nova | Uma hora para leste: os dois foram refeitos em 0,1 s. O aviso com data tocou na hora nova, sem atraso. O diário foi cancelado 40 s antes da hora, pelo começo do teste seguinte. Repetido sem mudar o fuso, depois de cerca de 65 minutos fora do carregador, com a tela desligada na maior parte do tempo e pouco uso: os dois tocaram na hora, com 0 s de diferença. Como houve uso, não prova a economia de energia mais profunda, que exige o celular parado |
| (b) Dois adiados ao mesmo tempo | Os dois voltaram, cada um no seu horário, sem abrir o app | Um aviso adiado voltou 3 min depois, sem atraso, e o outro horário tocou na hora. Dois adiados juntos, só no emulador |
| (c) 400 avisos | Aceitos em cerca de 2 s; refeitos na mudança de fuso em 0,3 s, depois da atualização e depois de reiniciar, em 0,8 s | Aceitos em 6,8 s. Refazer os 400 não foi medido |
| (c) Perto de 500 | Exatamente 500 aceitos; ver 3.1 | Igual: o 501º foi recusado com erro, e a biblioteca o guardou |
| (d) Filtro da dose já registrada | Filtrou o aviso com data, o diário e o repetido pela viagem para oeste; o aviso de controle tocou | Filtrou o aviso com data e o diário; o de controle tocou na hora. Viagem para oeste só no emulador |
| (e) Sem `google-services.json` | O app compila, abre, agenda e avisa. O Firebase nativo só registra que não foi configurado | Igual: abre, agenda e avisa |
| Horário que não existe | Ver 3.1 | Só no emulador |

**O desenho está confirmado.** O autor lembra de dois avisos iguais no teste do fuso, com um minuto entre eles. Eram dois mesmo os previstos, às 11:22 e às 11:23, mas o diário registra só o primeiro e o cancelamento do segundo antes da hora. Pelo código da biblioteca, um aviso cancelado não aparece. Na repetição, no mesmo dia, o diário e a captura de tela concordam: dois avisos diferentes, "Fuso: com data" às 12:14 e "Fuso: diário" às 12:15. Dois avisos com um minuto entre eles são o esperado desse teste, e não uma repetição. O APK da prova fica no GitHub Actions até 27/01/2027; depois disso, a mesma branch gera outro.

**Consequência para a T-602:** agendar 400 avisos pelo JavaScript levou 6,8 s no aparelho, cerca de 17 ms cada. A agenda precisa ser aplicada por diferença (3.3), sem segurar a tela.

Numa instalação nova, a permissão de alarmes exatos estava no padrão, sem autorização dada; o teste a concedeu por comando.

## 4. Telas

| Tela | Conteúdo | Cuidado |
|---|---|---|
| **Hoje** | Grupos por horário, "Tomei" em cada dose, "Tomei todos", "se necessário" no fim. Depois de uma mudança de fuso, a explicação no alto (DEC-81) | É a tela inicial. Nada de menu antes do registro. Avisos e doses de ontem ficam abaixo, para nada mudar de lugar na hora do toque (DEC-49 a DEC-57, DEC-60) |
| **Corrigir registro** | Situação, dia, hora e observação; apagar o registro | Abre só um registro por vez, com o que está gravado. Apagar pede confirmação (DEC-58) |
| **Horário** (notificação) | Só as doses daquele dia e horário | Data visível; botões no alto, sem rolagem no caso comum |
| **Remédios** | Em uso, começam depois, encerrados | Estado em texto |
| **Editar** | Nome, quantidade, horários, dias, início (só antes de começar) e fim; encerrar, retomar e apagar | Começa do zero a cada abertura (E-151). Encerrado, mostra só nome e observação até tocar em "Retomar uso" |
| **Histórico** | Por dia, com filtro por remédio; "Abrir" leva à tela do dia, para registrar e corrigir | Partes de 30 dias. O aviso de lista incompleta fica no alto, porque a lista não tem um fim à vista (DEC-64 a DEC-66) |
| **Ajustes** | RF-50 | — |

- Visual "Medical Clean" do Aferi: primária `#2563EB`, fundo claro, cantos suaves. **Vermelho só para apagar:** erro de campo e avisos usam âmbar, com ícone e texto. "Sem registro" usa cor neutra.
- Cor escolhida em código vem de `usePalette()`, em `src/theme/useColorScheme.ts`; nas classes, do par `light-`/`dark:`. As duas leem a mesma fonte.
- `Alert.alert` não funciona na Web; usar o equivalente de `bp-tracker/src/components/ui/ConfirmDialog.tsx`.
- Preservar `inlineRem: 16` (`bp-tracker/metro.config.js`): sem ele, o texto nativo ficava menor (E-124).
- **Nome do app:** campo `name` do `app.json`. As telas o leem pela constante `APP_NAME`; a página de política também deve usá-la. O pacote é outro campo do mesmo arquivo.

## 5. Do Aferi para o med-tracker

| Arquivo do Aferi | Aqui | Aproveitamento |
|---|---|---|
| `CLAUDE.md`, `constitution.md` | `constitution.md` | Adaptado |
| `app.config.ts`, `eas.json`, `metro.config.js`, `tailwind.config.js` | Mesmos nomes | Adaptar; tirar voz, câmera, Sentry e Crashlytics |
| `vercel.json` | `vercel.json` | Adaptado (T-006): só `main` e `staging` publicam, e todo endereço com extensão é arquivo |
| `public/app-sw.js`, `src/services/registerAppShell.*.ts` | `public/app-sw.js`, `src/features/offline/useOfflineApp.*.ts` | Adaptado (T-306): a versão nova só vale depois de completa, e os arquivos da anterior ficam até a troca seguinte |
| `.github/workflows/ci.yml` | Mesmo nome | Só lint, tipos, testes, rules e Web |
| `.github/workflows/android-e2e.yml`, `tools/e2e-android/` | Mesmos nomes | Adaptar os cenários |
| `app/_layout.tsx`, `app/(app)/_layout.tsx` | Mesmos nomes | Adaptar; quatro abas |
| `app/record.tsx`, `src/features/reminders/useNotificationRedirect.*.ts` | `app/(app)/slot/[day]/[time].tsx`, `src/features/reminders/useOpenTappedReminder.ts` | Refeitos; levam dia e horário, e a tela em que a pessoa estava continua por baixo |
| `app/consent.tsx`, `app/onboarding.tsx` | Mesmos nomes | Textos novos |
| `src/services/firebase/firebase.*.ts`, `limit-auth-opening.ts` | Mesmos nomes | Quase igual, sem Messaging |
| `src/features/auth/*` | Mesma pasta | Quase igual; exclusão com três coleções |
| `src/features/auth/ensureUserProfile.ts` | Mesmo nome | Reduzido: sem nome, e-mail, foto e fuso |
| `src/features/privacy/*`, `onboarding/*`, `theme/*` | Mesmas pastas | Quase igual |
| `src/features/readings/reading-outbox.ts`, `useResumeInterruptedWrites.ts` | `src/features/offline/unsent-writes.ts` | Refeito (T-401): uma entrada por gravação (DEC-36); nas doses, uma por vez (DEC-47) |
| `src/features/readings/history-copy.repo.ts` | `src/features/offline/confirmed-copy.ts` | Refeito (T-401), sem `loadBundle` |
| `src/features/readings/history-windows.ts` | `src/features/doses/` | Adaptar para dia em texto |
| `src/features/readings/readings.repo.ts`, `reading.schema.ts` | `doses.repo.ts`, `dose.schema.ts` e pares em `medications/` | Refeitos no mesmo padrão |
| `src/features/readings/useToday.ts` | `src/features/doses/` | Quase igual |
| `src/features/reminders/localReminders.*.ts` | `src/features/reminders/device-reminders.*.ts` | Manter fila e identificadores; trocar o plano |
| `src/features/reminders/useReminderSettings.tsx` | `RemindersProvider.tsx`, `useReminderControls.ts` e `reminder-preferences.storage.ts` | Simplificado: preferência só do aparelho |
| `src/features/reminders/useNotificationRedirect.*`, `reminders-blocked.ts` | Mesmos nomes | Adaptar |
| `src/lib/reminder-plan.ts` | `src/domain/reminder-plan.ts` | Refeito |
| `native-modules/aferi-reminders/` | `native-modules/med-reminders/` | Adaptar (3.5) |
| `native-modules/aferi-system-bars/` | `native-modules/system-bars/` | Faixa dos botões e, desde a T-402, o tema do calendário e do relógio (`restoreTheme`) |
| `src/domain/bp-classification.ts` | — | Sem equivalente: o app não classifica |
| `src/lib/csv.ts`, `file.*.ts`, `src/features/export/` | Mesmos nomes | Novas colunas; mesmo cuidado com fórmulas e cache; também protege o que parece data |
| `src/lib/logger.ts` | Mesmo nome | Novos campos proibidos |
| `src/lib/firestore-paths.ts`, `legal.ts` | Mesmos nomes | Adaptar |
| `src/theme/*`, `src/components/ui/*` | Mesmas pastas | Quase igual |
| `src/components/bp/RemindersBlockedNotice.tsx`, `ReminderOfferCard.tsx` | `src/components/med/` | Adaptar |
| `firestore.rules`, `firestore.indexes.json` | Mesmos nomes | Refeitos no mesmo padrão |
| `tests/*.rules.test.ts`, `jest.rules.config.js` | Mesmos nomes | Refeitos |
| `tools/e2e-web/`, `test-mocks/audit-accessibility.ts` | Mesmos nomes | Adaptar |
| `__tests__/app-name.test.ts`, `__tests__/theme/contrast.test.ts` | Mesmos nomes | Quase igual |
| `tools/with-picker-colors.js` | Mesmo nome | Adaptado: também define o fundo, que no Android 14 ficava branco no tema escuro |
| `src/components/ui/DateTimeField.*.tsx` | Mesmos nomes | Refeito: começa vazio, e na Web o campo fica sempre à vista (DEC-40) |
| `tools/with-gwp-asan-off.js` | Avaliar em T-105 | Só se o problema existir aqui |
| `functions/`, `pocs/`, voz, fotografia, relatório PDF | — | Não vêm |

## 6. Exportação CSV

Colunas: `data;horario_previsto;remedio;quantidade;situacao;hora_registrada;observacao;enviada_em`.

- Uma linha por dose tomada, pulada ou sem registro, até agora, da mais antiga para a mais nova. Doses futuras não entram.
- Sem a confirmação do servidor, `situacao` diz o mesmo que a tela ("Sem registro neste aparelho", "Situação desconhecida"), nunca "Sem registro".
- `hora_registrada` e `enviada_em` levam dia e hora: a dose das 23:50 pode ter sido tomada no dia seguinte. Em `horario_previsto`, o remédio sem horário diz "se necessário".
- Formato de `bp-tracker/src/lib/csv.ts`: `;`, BOM (marca que preserva os acentos no Excel) e `sep=;`. Texto que começa com `=`, `+`, `-` ou `@` é protegido, inclusive **nome e quantidade**, que aqui são livres. O mesmo vale para o que parece data: sem a proteção, a quantidade "1/2" vira 1º de fevereiro (DEC-71).
- Registro ainda não enviado sai com "pendente" em `enviada_em`.
- Código: `src/features/export/` escolhe o período, lê e monta as linhas; `src/lib/csv.ts` escreve o formato; `src/lib/file.*.ts` entrega o arquivo.
- No Android, o arquivo fica no cache do app por 5 minutos, para o outro app terminar de ler. O que sobrar sai ao abrir o app, ao sair da conta e ao excluí-la.
- **Conferido** no LibreOffice, com e sem a proteção (29/12/2026). **Falta abrir no Excel**, que não existe neste ambiente.

## 7. Segurança

- **Rules:** seção 7 do modelo de dados. O texto passou no emulador em 28/12/2026, com 13 testes que cobrem os casos RP-01 a RP-07 e RN-01 a RN-19. Os testes foram temporários; os definitivos nascem em T-202.
- **Segredos:** `.env.local` e variáveis da Vercel e segredos do GitHub, usados só pelo APK de teste. `.env.example` sem valores.
- **Aparelho:** `allowBackup: false`, e `tools/with-private-data.js` tira tudo também da cópia direta de um celular para outro. O app do Aferi só tem o primeiro; as demonstrações dele já faziam isso (`bp-tracker/demos/android-capture/plugins/with-no-backup.js`). Os dados locais ficam na área privada do app, sem criptografia própria, como em D-048.
- **Web:** a cópia do Firestore fica no navegador (IndexedDB) e é apagada ao sair (DEC-33). No Aferi isso ficou pendente (Q-067). O SDK só deixa apagá-la com a instância encerrada; por isso, o banco é pedido a `currentFirestore()` a cada uso, e nunca guardado em variável.
- **App Check** (barreira contra uso da API fora do app): fora do MVP (DEC-86). No Aferi, o Android em produção está sem ele (`bp-tracker/RELEASE_CHECKLIST.md` §5).

## 8. Uso da cota gratuita

Estimativa para 4 remédios e 12 doses por dia, **ainda não medida**:

| Ação | Leituras por dia |
|---|---|
| 10 aberturas (3 dias de doses, remédios, agendas e perfil) | cerca de 510 |
| 2 consultas ao Histórico (30 dias) | cerca de 720 |
| 12 registros (2 leituras das rules em cada) | cerca de 24 |
| **Total** | **cerca de 1.250** |

O limite é de 50 mil por dia no projeto: por volta de 40 pessoas ativas. Basta para uso próprio e para um teste fechado de 12 pessoas. Por isso a tela Hoje escuta só três dias, e não um mês.

## 9. Testes

| Nível | O que cobre | Ferramenta |
|---|---|---|
| Domínio puro | Ocorrências, versões da agenda, situação da dose, plano de avisos, CSV | Jest, com fusos fixos |
| Propriedades | Sequências ao acaso de mudanças e registros | Jest, semente fixa |
| Rules | RP-01 a RP-07 e RN-01 a RN-19 | Emulador do Firestore |
| Sincronização | Rede que cai, app fechado, dois aparelhos, resposta perdida | Emulador, modelo de `tests/random-use.rules.test.ts` |
| Telas | Comportamento, papéis, nomes, textos proibidos | Testing Library |
| Tema | Contraste AA | Jest |
| Web de ponta a ponta | Do login ao CSV; todas as telas em pé, deitado, a 200% e no computador; servidor mudo; alvos de 48 px | Playwright e emuladores |
| Android de ponta a ponta | Avisos, adiar, reinício, fuso, sem rede; todas as telas com a letra no máximo, em pé e deitado, nos dois temas; Android 14 e 10 | Emulador Android, no GitHub: quando muda a parte nativa ou o próprio teste, ou à mão ([como funciona](../../tools/e2e-android/README.md)) |
| Aparelho | Doze real, fabricante, TalkBack, 14 dias de uso | Roteiro manual |

**Casos obrigatórios do domínio**

1. Dose no primeiro e no último dia; um dia antes e um depois.
2. Virada de mês, de ano e 29 de fevereiro.
3. Relógio que adianta e que atrasa, em `America/New_York`; `America/Sao_Paulo` hoje e em 2018, quando havia horário de verão.
4. Mudança de fuso entre o cadastro e o cálculo.
5. Troca de horário hoje, amanhã, encerramento e retomada, sem mudar o passado.
6. Dois remédios no mesmo horário, um deles só em alguns dias e outro com fim.
7. Dose registrada antes da hora: aquele aviso some, e o do dia seguinte fica.
8. Nenhum aviso depois do fim ou do encerramento.
9. Nunca mais de 400 avisos no plano e nunca dois para o mesmo dia e horário.
10. Dados incompletos resultam em "desconhecida", nunca em "sem registro".

**Regra do emulador:** o passo que só o emulador provou fica marcado assim, e o roteiro de aparelho o repete.

## 10. Ambientes e entrega

| Ambiente | Branch | Firebase | Web | Android |
|---|---|---|---|---|
| Local e CI | qualquer | Emuladores, projeto `demo-med-tracker` | Playwright | Emulador |
| Teste | `staging` | Projeto de teste | Vercel, fechada por login (DEC-83) | APK feito no GitHub, com pacote próprio (DEC-82 e DEC-85) |
| Produção | `main` | Projeto de produção | Vercel | APK feito no GitHub, com a chave do autor (DEC-87); Play Store depois |

- O PR precisa de CI verde. Depois que a proteção de branch existir, isso é obrigatório.
- As rules são publicadas à mão, primeiro no projeto de teste, e **antes** do app que depende delas.
- Release: PR `staging` → `main`, testes, rules, Web, APK e registro.
