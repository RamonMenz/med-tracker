# CLAUDE.md — como trabalhar neste repositório

App para Android e Web que **lembra** a pessoa de tomar os remédios nos horários que ela cadastrou e **registra** cada dose. Os lembretes existem só no Android. "med-tracker" é nome provisório. Responda e escreva em português do Brasil.

**Antes de qualquer mudança, leia a [constituição](./constitution.md).** Ela vale para tudo e não é repetida aqui. Se este arquivo e ela discordarem, vale ela.

## Onde está cada coisa

| Documento | Para quê |
|---|---|
| [constitution.md](./constitution.md) | Regras de segurança do paciente, privacidade, custo, arquitetura, código e testes |
| [spec.md](./specs/001-mvp/spec.md) | O que o app faz e o que não faz |
| [plan.md](./specs/001-mvp/plan.md) | Como é feito, e o que foi provado no emulador e no aparelho |
| [data-model.md](./specs/001-mvp/data-model.md) | Documentos do banco, consultas e casos das regras |
| [tasks.md](./specs/001-mvp/tasks.md) | Tarefas (T) e o que falta: **a situação atual está aqui** |
| [decisions.md](./specs/001-mvp/decisions.md) | Decisões (DEC), perguntas em aberto (A), riscos (R) e glossário |
| [primeiro-deploy.md](./docs/primeiro-deploy.md) | Homologação e produção, passo a passo, só pelo navegador |
| [dependencias.md](./docs/dependencias.md) | Versões escolhidas e alertas do `npm audit` |
| [status-2026-12-29.md](./docs/status-2026-12-29.md) | Balanço daquela data, com uma nota do que mudou depois |
| [analise-2027-01-02.md](./docs/analise-2027-01-02.md) | Achados da análise de 02/01/2027, com evidência e tamanho |
| `tools/*/README.md` | Testes de ponta a ponta ([Web](./tools/e2e-web/README.md), [Android](./tools/e2e-android/README.md)), [emuladores](./tools/emulators/README.md) e [conferência do Firebase](./tools/firebase-check/README.md) |

## Comandos

Node 22.13 ou mais novo. Comece com `npm ci`.

```bash
npm start                # servidor de desenvolvimento do Expo
npm run web              # abrir no navegador; pede .env.local (modelo: .env.example)
npm run build:web        # gerar a versão Web em dist/
npm run lint             # regras de código
npm run typecheck        # tipos
npm test                 # testes do app
npm run test:rules       # regras do banco, no emulador; pede Java 21
npm run test:e2e:web     # Web no Chromium, com emuladores; pede Java 21 e Playwright
npm run check:firebase   # confere o projeto Firebase de teste; só o autor, com a conta dele
```

Antes de cada commit: `npm run lint`, `npm run typecheck` e `npm test`. Mudou `firestore.rules`? Também `npm run test:rules`. O APK é compilado e testado no GitHub.

## Fluxo

1. `git fetch origin` e crie a branch a partir de `origin/staging`: `feat/…`, `fix/…`, `docs/…` ou `chore/…`.
2. Uma preocupação por PR. Mudou o comportamento? A spec muda no mesmo PR.
3. Abra o PR para a `staging`, dizendo o que foi executado e o que **não** foi conferido.
4. **O autor faz o merge.** Nunca faça merge, nem push direto na `staging` ou na `main`.

## Só o autor faz

- Consoles: Firebase, Vercel e configurações do GitHub, inclusive publicar regras e índices do banco.
- Criar, guardar e cadastrar a chave do APK de produção e os segredos.
- Testes no aparelho. O que só passou no emulador é registrado assim.
- Produção: o PR `staging` → `main` e tudo o que vem com ele.
- Mudar a constituição e responder às perguntas em aberto (A).

Precisa de algo daqui? Escreva no PR o passo a passo e o que ele deve devolver. Nunca peça o valor de um segredo.

## DEC e T sem número repetido

Há sessões em paralelo: o último número da `staging` pode já estar em uso num PR aberto.

1. Procure o maior número na `origin/staging` **e** nos PRs abertos (título, descrição e arquivos). Use o seguinte. As T seguem a fase: na fase 6, depois da T-606 vem a T-607.
2. Reserve logo: abra o PR como rascunho, com o número no título, antes de escrever o resto.
3. Confira de novo antes de tirar o PR do rascunho. Se dois usaram o mesmo número, fica com ele o PR de número menor; o outro renumera o seu em todos os arquivos.
4. Número usado não volta, nem se o PR for fechado. Uma DEC não é apagada nem reescrita: outra a substitui e a cita.
5. Uma DEC diz o que foi decidido e a alternativa descartada. Se a ideia foi sua, diga no PR que é proposta.
6. Uma T só recebe `[x]` quando o critério foi **executado**, com o resultado no PR.

## Nunca

- **Orientação médica:** nada de sugerir remédio, dose, horário ou o que fazer com uma dose sem registro ([constituição §1](./constitution.md#1-o-app-lembra-e-registra-não-orienta), [spec §4](./specs/001-mvp/spec.md#4-segurança-do-paciente)).
- **Dado de saúde em log, erro ou serviço de terceiros.** O nome de um remédio já é dado de saúde. Testes e capturas usam só dados sintéticos ([constituição §2](./constitution.md#2-privacidade-lgpd)).
- **Segredo** no repositório, no PR ou no chat: `.env.local`, chaves, senhas, `google-services.json`.
