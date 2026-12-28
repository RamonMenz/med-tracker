# Constituição do med-tracker

Regras que valem para todas as especificações, decisões e entregas. Uma entrega que viole uma delas não está pronta.

Adaptada de `bp-tracker/CLAUDE.md` e `bp-tracker/constitution.md`, do Aferi, app de registro de pressão do mesmo autor. As referências `D-`, `E-` e `Q-` são do registro dele, em `bp-tracker/docs/relatorio/decisoes-e-evidencias.md`.

**Projeto:** pessoal, de autor único, sem prazo. **"med-tracker" é nome provisório.**

## 1. O app lembra e registra; não orienta

1. O app nunca sugere remédio, dose, horário ou intervalo. Tudo isso é digitado pela pessoa.
2. Não confere interação, alergia, duplicidade nem dose máxima, e não insinua que confere.
3. Não diz o que fazer com uma dose não registrada. Em caso de dúvida, remete ao médico ou ao farmacêutico.
4. Não usa linguagem alarmista nem de culpa. "Sem registro", nunca "você esqueceu".
5. Mostrar uma informação errada é pior do que dizer que ela não está disponível.

O detalhamento, com o que fica fora do escopo por esse motivo, está na [spec, seção 4](./specs/001-mvp/spec.md#4-segurança-do-paciente).

## 2. Privacidade (LGPD)

1. O nome de um remédio revela uma condição de saúde. Remédios, agendas, doses e observações são **dados sensíveis**.
2. Nada disso vai para log, relatório de erro, telemetria ou serviço de terceiros. O `uid` é aceitável em log.
3. O app grava só o que usa. Nome, e-mail e foto ficam no Firebase Auth e não são copiados para o banco.
4. O consentimento vem antes de qualquer dado de saúde, com versão e hora do servidor.
5. Excluir a conta apaga **de fato** os dados, no servidor e no aparelho, e o app só afirma o que conferiu. No Aferi, a tela dizia que as medições tinham sido apagadas, e elas ficavam (E-101, E-117).
6. Testes e capturas usam só dados sintéticos.

## 3. Custo zero

1. Nenhum custo recorrente. O Firebase fica no plano Spark, **sem Cloud Functions**.
2. Nenhuma funcionalidade pode depender de um servidor que o plano não oferece. No Aferi, os lembretes por push foram escritos e nunca implantados (Q-060).
3. Passar ao Blaze exige decisão do autor registrada em [decisões](./specs/001-mvp/decisions.md).

## 4. Arquitetura

1. O cliente fala **direto** com o Firestore. Não há API intermediária. Quem protege os dados são as Security Rules.
2. Fluxo de dependência: `app/` → `features/` → `services/` → `lib/`. Nunca ao contrário.
3. `app/` só compõe telas e nunca importa `firebase/*`.
4. Toda leitura e escrita fica num repositório da feature (`*.repo.ts`).
5. Todo caminho do Firestore vem de `src/lib/firestore-paths.ts`.
6. `src/domain/` e `src/lib/` são puros: sem I/O, sem React, com a hora atual e o fuso recebidos por parâmetro.
7. Diferença de plataforma fica em arquivos `.native.ts` e `.web.ts`, não em `if` espalhado.
8. Mudou o modelo de dados? No mesmo commit mudam o schema Zod, o tipo, as rules, os testes de rules e o índice.

## 5. Código

1. TypeScript estrito. `any` e `@ts-ignore` são proibidos.
2. Dado do Firestore ou do disco é `unknown` até passar por um schema Zod.
3. Só componentes funcionais. A lógica mora no hook; o componente mostra.
4. `useEffect` só para sincronizar com sistema externo. Toda escuta devolve o seu cancelamento.
5. Formulário aberto para um item começa do zero a cada abertura. No Aferi, uma tela reaproveitada gravou os valores de outra medição (E-151); aqui, trocaria um remédio por outro.
6. Export nomeado, alias `@/`, um componente por arquivo. Nomenclatura do `CLAUDE.md` §3.5 do Aferi.
7. Dependência nova exige justificativa: peso, manutenção e compatibilidade com o Expo.
8. O nome do app vem de um só lugar, configurável. Nenhum texto o escreve à mão.

## 6. Erros e falta de rede

1. Falta de rede **não é erro**. O registro vale na hora e aparece como "Pendente de sincronização".
2. O que a tela disse que guardou não se perde se o app for fechado (E-138).
3. Todo erro tem mensagem em português, sem código nem texto do Firebase.
4. Todo `catch` faz algo: registra o escopo ou avisa a pessoa.
5. Nenhuma espera é infinita. Se o servidor se cala, a tela diz (E-205, E-207).
6. Apagar exige confirmação que diga **o que** será apagado.

## 7. Acessibilidade é critério de aceite

1. Alvos de toque de pelo menos 48 × 48 dp; corpo de texto de pelo menos 16 px.
2. A fonte do sistema nunca é travada. As telas funcionam com 200% de zoom e a letra no máximo.
3. Contraste AA (4,5:1 em texto; 3:1 em controles) nos temas claro e escuro, conferido por teste.
4. Nenhuma informação só por cor.
5. Todo controle tem papel e nome. Botões repetidos dizem a que se referem ("Tomei, Remédio A, 08:00").
6. O estado vai também em `aria-*`, porque o react-native-web ignora `accessibilityState` (E-171).

## 8. Testes

1. Obrigatórios: domínio puro, geração do CSV e rules com casos negativos.
2. Defeito corrigido ganha antes um teste que falha.
3. O fluxo principal da Web roda no CI contra os emuladores, com as rules reais.
4. Emulador não é aparelho. O que só foi visto no emulador é registrado assim.

## 9. Trabalho e registro

1. **Spec primeiro.** Código sem requisito na spec não entra. Mudou o comportamento? A spec muda no mesmo PR.
2. Mudanças pequenas, uma preocupação por PR.
3. Branches: `feat/…`, `fix/…`, `docs/…` e `chore/…` saem da `staging` e voltam por PR. A `staging` vai para a `main` por PR de release. Nada é enviado direto para a `main` nem para a `staging`.
4. Commits semânticos em português, no imperativo: `feat(doses): registrar dose pulada`. Escopos: `auth`, `medications`, `doses`, `reminders`, `history`, `export`, `rules`, `ui`.
5. Antes de cada commit: lint, typecheck e testes.
6. Nunca versionar segredos, `google-services.json` ou `.env`. A configuração Web do Firebase é pública por natureza, mas também fica fora do repositório.
7. Fato, hipótese e decisão são registrados como coisas diferentes. Só está "verificado" o que foi executado.
8. Textos para o leitor: frases curtas e termo técnico explicado na primeira vez ou no [glossário](./specs/001-mvp/decisions.md#6-glossário).

## Mudança desta constituição

Só o autor muda, por PR próprio, com o motivo na descrição.
