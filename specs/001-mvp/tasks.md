# Tarefas — 001 MVP

Cada fase termina com algo que dá para conferir. Cada tarefa cabe em um PR pequeno para a `staging`.

**Onde se confere:** 🤖 CI ou emulador · 📱 aparelho físico · 👤 depende do autor (conta, console ou decisão)

Uma tarefa só é marcada com `[x]` quando o critério foi **executado**, com o resultado no PR.

**Pronto, em toda tarefa de código:** lint, tipos e testes passam; a spec foi atualizada se o comportamento mudou; não há dado de saúde em log; textos em português conferidos contra a [spec §4](./spec.md#4-segurança-do-paciente).

## Fase 0 — Preparação

- [x] **T-001** 👤 Revisar e aprovar as specs neste PR.
- [ ] **T-002** 👤 Proteger `main` e `staging`: PR obrigatório; CI obrigatório, com os três jobs: "App (lint, tipos e testes)", "Regras do banco (emulador do Firestore)" e "Web de ponta a ponta (Chromium e emulador)".
- [ ] **T-003** 👤 Criar os dois projetos Firebase (teste e produção), no Spark, com login do Google e Firestore. **Escolher a região com cuidado: ela não muda depois.** O de teste primeiro; o de produção, só depois da homologação (DEC-84). **O de teste está pronto** desde 31/12/2026, em `southamerica-east1`.
- [ ] **T-004** 👤 Criar o projeto na Vercel, com as variáveis de cada ambiente.
- [ ] **T-005** Chave do APK de produção, só pelo navegador (DEC-87). 🤖 Pronto: a página que a cria, a assinatura testada no CI e o workflow `apk-producao.yml`. O pacote está confirmado (DEC-88). 👤 Falta criar a chave e cadastrá-la no GitHub ([passo 12](../../docs/primeiro-deploy.md)). *Pronto quando* a cópia guardada abre na página.
- [x] **T-006** 🤖 Preparar o primeiro deploy só pelo navegador: `vercel.json`, página da T-704 na prévia, APK de teste pelo GitHub e [passo a passo](../../docs/primeiro-deploy.md) (DEC-82 e DEC-83). *Pronto quando* a build da Vercel passa aqui com valores de mentira, e o GitHub compila e assina o APK de 64 bits.

**Fase pronta quando:** as specs estão na `staging`, e os dois projetos Firebase existem.

## Fase 1 — Fundação

- [x] **T-101** 🤖 Criar o projeto Expo com TypeScript estrito, ESLint, Jest e versões conferidas. *Pronto quando* um teste de exemplo passa, e `npm audit` tem cada achado explicado ([dependências](../../docs/dependencias.md)).
- [x] **T-102** 🤖 CI com lint, tipos e testes em PR e na `staging`, sem segredos. *Pronto quando* um erro proposital falha o CI.
- [x] **T-103** 🤖 Configuração: `APP_NAME` única, `.env.example`, erro claro para variável ausente, backup desligado. *Pronto quando* um teste falha se o nome for escrito à mão (RNF-09).
- [x] **T-104** 🤖 Tema, tokens e peças de `ui/`. *Pronto quando* o teste de contraste passa nos dois temas, e o de papéis e nomes cobre as peças.
- [x] **T-105** 🤖 Primeira versão Android e Web com uma tela. *Pronto quando* o APK abre no emulador, e a Web, no Chromium. Conferir no Android o endereço malformado descrito em [dependências](../../docs/dependencias.md), e as peças da T-104: medidas, tema, teclado, botão Voltar no diálogo e cor do relógio e dos ícones do sistema.
- [x] **T-106** 🤖📱 **Prova dos lembretes**, descartável, antes de construir o resto. Conferir: (a) aviso com data recalculado na mudança de fuso com o app fechado; (b) dois adiados ao mesmo tempo; (c) 400 avisos agendados e o que ocorre perto de 500; (d) filtro nativo do aviso já registrado (DEC-29); (e) biblioteca sem `google-services.json`. *Pronto quando* cada item tem resultado no emulador **e** em um aparelho, e o plano §3 foi confirmado ou corrigido. **Emulador feito em 28/12/2026 ([plano §3.8](./plan.md#38-prova-dos-lembretes-t-106)); aparelho em 30/12/2026.** Dois adiados ao mesmo tempo, só no emulador; no aparelho, um.

**Fase pronta quando:** o app vazio roda nas duas plataformas, e o desenho dos lembretes foi provado.

## Fase 2 — Dados, rules e domínio

- [x] **T-201** 🤖 `firestore.rules`, índices, caminhos, tipos e schemas Zod. *Pronto quando* os schemas aceitam e recusam os mesmos casos que as rules.
- [x] **T-202** 🤖 Testes das rules e job no CI. *Pronto quando* RP-01 a RP-07 e RN-01 a RN-19 passam, e tirar uma condição da rule faz algum falhar.
- [x] **T-203** 🤖 Domínio da agenda. *Pronto quando* passam os casos 1 a 6 e 10 do [plano §9](./plan.md#9-testes).
- [x] **T-204** 🤖 `planReminders`. *Pronto quando* passam os casos 7 a 9, inclusive com agendas ao acaso.
- [x] **T-205** 👤 Publicar rules e índice no projeto de teste. *Pronto quando* o console mostra a versão e o índice ativos. **Conferido** em 31/12/2026 pelo efeito: a página da T-704 usou o índice, e o banco recusou a dose repetida.

**Fase pronta quando:** as regras de negócio existem e estão testadas, sem nenhuma tela.

## Fase 3 — Conta e consentimento

- [x] **T-301** 🤖 Login com Google na Web e no Android, sessão que persiste e abertura com servidor mudo. *Pronto quando* RF-01 e RNF-03 passam nos emuladores.
- [x] **T-302** 👤📱 Login real no projeto de teste, com o certificado do [APK de teste](../../docs/primeiro-deploy.md). *Pronto quando* o autor entra no aparelho. Confirmar se `google-services.json` é mesmo dispensável. **Conferido** em 31/12/2026: o autor entrou no celular com o APK do GitHub, gerado sem esse arquivo, e viu lá o remédio cadastrado na Web.
- [x] **T-303** 🤖👤 Consentimento, política de privacidade e apresentação. *Pronto quando* RF-02 passa, inclusive por link direto. Textos aprovados pelo autor em 28/12/2026; o responsável e o contato ficam na A-09.
- [x] **T-304** 🤖 Sair, com aviso de pendências e limpeza do aparelho e do navegador, inclusive da cópia do aceite. A T-303 fez só a saída simples, para quem não autoriza. *Pronto quando* RF-03 passa, e não sobra dado no IndexedDB.
- [x] **T-305** 🤖 Excluir a conta, com retomada e nova identificação, também para quem não aceita uma versão nova da política. *Pronto quando* RF-04 passa com falha simulada **em cada etapa**, e o banco é lido depois para provar que está vazio.

- [x] **T-306** 🤖 Web que abre sem internet (DEC-30), adaptando `app-sw.js` e `registerAppShell` do Aferi. Antes da T-505. *Pronto quando*, no Chromium e sem rede, a página fechada reabre na mesma conta; uma versão nova vale na primeira abertura com rede; uma publicação pela metade não impede de abrir; e só arquivos do app ficam guardados, sem conta nem dado de saúde.

**Fase pronta quando:** dá para entrar, aceitar, sair e excluir a conta nas duas plataformas, e a Web abre sem internet.

## Fase 4 — Remédios e agenda

- [x] **T-401** 🤖 Repositório de remédios e agendas, com cópia local no Android. *Pronto quando* um cadastro sem rede sobrevive ao fechamento e sobe uma vez, a fila também sobe quando a mesma conta volta a entrar sem fechar o app (o `ConsentProvider` troca a instância do banco), `unsent.repo.ts` conta o que está nela, sair e excluir a conta a apagam (`eraseLocalAccountData.ts`), e as regras de extração do Android excluem os dados locais também da cópia de um celular para outro, que `allowBackup: false` pode não impedir em alguns fabricantes.
- [x] **T-402** 🤖 Lista e cadastro. *Pronto quando* RF-10 a RF-14 passam na Web e com a letra no máximo. O que esses requisitos dizem da tela Hoje está conferido só no cálculo das doses; na tela, fica para a T-502.
- [x] **T-403** 🤖 Mudar, encerrar e retomar. *Pronto quando* RF-15 a RF-17 passam, e abrir dois remédios seguidos não mistura dados. O que esses requisitos dizem do Histórico e dos lembretes está conferido só no cálculo das doses; na tela e no aparelho, fica para a T-503, a T-602 e a T-701.
- [x] **T-404** 🤖 Apagar remédio e histórico. *Pronto quando* RF-18 passa com interrupção no meio. A dose atrasada de outro aparelho já é recusada pelas rules; a explicação na tela está conferida com a mudança de um remédio, porque o app ainda não registra doses (T-501).

**Fase pronta quando:** a agenda completa pode ser montada e mudada sem alterar o passado.

## Fase 5 — Hoje e registro

- [x] **T-501** 🤖 Repositório de doses e reenvio, ligado também à pergunta da RF-15 (`RECORDED_DOSE_IDS` em `useChangeMedication.ts`, DEC-41) e ao aviso de dose recusada porque o remédio foi apagado (RF-18). *Pronto quando* RF-26 e META-3 passam no teste de uso ao acaso, com queda de rede, app fechado e dois aparelhos. Ainda sem tela: o app só passa a registrar doses na T-503, que confere a RF-26 na Web e no Android de ponta a ponta.
- [x] **T-502** 🤖 Tela Hoje. *Pronto quando* RF-20 e B-04 passam, e carregando, incompleto e "sem registro" são diferentes. As doses de ontem abrem numa tela só do dia, até o Histórico existir (DEC-50).
- [x] **T-503** 🤖 Registrar, pular, "Tomei todos" e "se necessário". *Pronto quando* RF-21 a RF-23, RF-25 e META-2 passam. A observação da dose pulada (RF-22) entra com a correção, na T-504; aqui, só o "se necessário" pode ser desfeito.
- [x] **T-504** 🤖 Desfazer, corrigir e apagar registro, com a observação da dose pulada (RF-22). *Pronto quando* RF-24 passa. Registros de mais de dois dias atrás entram com o Histórico, na T-701 (DEC-58).
- [x] **T-505** 🤖 Segurança do paciente. *Pronto quando* o teste de textos proibidos cobre todas as telas, e SEG-04 e SEG-08 passam.

**Fase pronta quando:** o app já é útil sem lembretes, inclusive sem internet.

## Fase 6 — Lembretes no Android

- [x] **T-601** 🤖 Módulo `med-reminders`. *Pronto quando* adiar, reiniciar, atualizar, mudar o fuso e filtrar a dose já registrada funcionam no emulador com o app fechado (RF-33, RF-37 e B-21).
- [x] **T-602** 🤖 Aplicar o plano ao aparelho. *Pronto quando* RF-31 e RF-34 passam no emulador, e lista ainda não carregada não apaga avisos. Incluir o ícone da notificação: sem ele, aparece um quadrado branco na barra (visto na T-601).
- [x] **T-603** 🤖 Toque na notificação e tela do horário. *Pronto quando* RF-32 e META-1 passam com o app aberto, em segundo plano e fechado, e com aviso de ontem. Incluir o app encerrado pelo Android, mas ainda nos recentes: visto na T-601, um link novo reabre a tela com o link anterior. E o app com o processo vivo e a tela recriada: visto na T-602, o link não chega, e ele abre em Hoje.
- [x] **T-604** 🤖 Convite, Ajustes completos (RF-50), nome na notificação e avisos de bloqueio (DEC-77 a DEC-80). *Pronto quando* RF-30, RF-35, RF-36, RF-38 e RF-50 passam, e a tela diz quando um aviso não pôde ser agendado.
- [ ] **T-605** 📱 Um dia inteiro no aparelho, com o celular parado. *Pronto quando* há uma tabela com hora prevista e hora real de cada aviso, com e sem a permissão de alarmes. O app de prova já deu dois avisos na hora, depois de cerca de 65 minutos fora do carregador e com pouco uso (plano, 3.8). No app de verdade, um aviso das 07:00 tocou na hora (01/01/2027). Falta durante a noite, parado e fora do carregador, com e sem a permissão.
- [x] **T-606** 🤖 Dizer uma vez, depois de uma mudança de fuso, que os horários seguem a hora do celular (DEC-81). *Pronto quando* SEG-10 e B-03 passam na tela. Os avisos já seguem o fuso novo (T-601); faltava uma tarefa para o texto.

**Fase pronta quando:** os avisos chegam no aparelho do autor, e cada atraso está anotado.

## Fase 7 — Histórico e exportação

- [x] **T-701** 🤖 Histórico por dia, em partes, com aviso de lista incompleta, ligado à tela do dia, com as doses "se necessário", a correção de registros de qualquer dia e a barra de abas (DEC-63 a DEC-66). *Pronto quando* RF-40 passa.
- [x] **T-702** 🤖 Filtro por remédio (DEC-67 e DEC-68). *Pronto quando* RF-41 passa, inclusive para remédio encerrado.
- [x] **T-703** 🤖 CSV na Web e no Android (DEC-69 a DEC-72). *Pronto quando* RF-42 passa, com nome de remédio que começa por `=`.
- [x] **T-704** 👤 Com a [página de conferência](../../tools/firebase-check/README.md) (na prévia da Vercel ou com `npm run check:firebase`), depois da T-003 e da T-205: conferir a consulta por remédio no projeto de teste. O emulador não acusa índice faltando. Conferir também que duas criações da mesma dose, enviadas ao mesmo tempo, resultam em uma aceita e uma recusada ([plano §2.3](./plan.md#23-escrita-e-falta-de-rede)). *Pronto quando* a lista abre sem erro, e a segunda criação é recusada. **Conferido** em 31/12/2026: 300 de 300 com uma aceita e uma recusada, e o filtro achou o índice. De três rodadas, só o resultado da última foi copiado.
- [ ] **T-705** 👤 Medir as leituras de um dia de uso. *Pronto quando* o número real substitui a estimativa do plano §8.

**Fase pronta quando:** dá para levar o histórico a uma consulta.

## Fase 8 — Robustez e entrega

- [x] **T-801** 🤖 e2e da Web completo no CI: 360 px, 200%, celular deitado, servidor mudo, alvos de 48 px. *Pronto quando* todas as telas e perguntas são medidas nos cinco formatos, e nenhuma ação fica presa com o servidor mudo. O teclado aberto (RNF-02) não existe no Chromium: fica com o teste do Android.
- [x] **T-802** 🤖 e2e do Android no GitHub: sem rede, reinício, fuso, letra no máximo, temas. *Pronto quando* tudo passa no Android 14 e no 10 (RNF-08), e todas as telas e perguntas são medidas com a letra no máximo, em pé e deitado, nos dois temas.
- [x] **T-803** 🤖 Medir com um ano de histórico (RNF-07, DEC-73). *Pronto quando* o teste do Android com 2.912 doses passa.
- [ ] **T-804** 📱 TalkBack do login ao registro. *Pronto quando* o autor registra uma dose sem olhar a tela.
- [ ] **T-805** 👤 App Check decidido: fica fora (DEC-86). Falta preencher o responsável e o contato (A-09) e conferir a política de privacidade publicada.
- [ ] **T-806** 👤 Primeiro release (🤖 as [permissões que sobravam](./plan.md#36-permissões-e-play-store) já estão bloqueadas): `staging` → `main`, rules em produção, Web e APK com a chave própria ([passo a passo](../../docs/primeiro-deploy.md)).
- [ ] **T-807** 📱 Catorze dias de uso. *Pronto quando* o [critério de aceite](./spec.md#8-critério-de-aceite-do-mvp) foi preenchido.

**Fase pronta quando:** o MVP foi aceito.

## Fase 9 — Depois do MVP

Cada item começa por spec própria (`specs/002-…`).

- [ ] **T-901** 📱 Prova do botão "Tomei" na notificação com o app fechado (A-06).
- [ ] **T-902** 👤 Preparar a Play Store: A-03, A-04 e A-05.
- [ ] **T-903** Avaliar estoque, PDF, outros intervalos, dependentes e quantidade por horário.

## Ordem e paralelismo

`0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8`. A fase 7 não depende da 6 e pode vir antes se o aparelho não estiver disponível.

## Rastreio

| Requisitos | Tarefas |
|---|---|
| RF-01 a RF-04 | T-301 a T-306 |
| RF-10 a RF-18 | T-401 a T-404 |
| RF-20 a RF-26 | T-306, T-501 a T-505 |
| RF-30 a RF-38 | T-106, T-601 a T-606 |
| RF-40 a RF-42 | T-701 a T-705 |
| RF-50 | T-104, T-303 a T-305, T-604, T-703 |
| SEG-01 a SEG-11 | T-203, T-204, T-303, T-402, T-505, T-602, T-604, T-606 |
| B-01 a B-21 | T-106, T-202 a T-204, T-305, T-401 a T-404, T-501 a T-504, T-601 a T-606 |
| RNF-01 a RNF-09 | T-103, T-104, T-202, T-301, T-705, T-801 a T-804 |
