# med-tracker

Aplicativo para lembrar a pessoa de tomar os remédios nos horários certos e registrar cada dose, para consultar depois.

O app lembra e registra. Ele não indica remédio nem dose e não substitui o médico ou o farmacêutico.

## Situação

- O projeto segue **Spec-Driven Development (SDD)**: primeiro as especificações, depois o código.
- As especificações do MVP foram **aprovadas**. As telas e os lembretes estão no código e passam nos testes com emuladores. O projeto Firebase de teste está ligado, e o login já funcionou num celular. Faltam o teste de um dia inteiro no aparelho e a produção.
- O que falta está nas [tarefas](./specs/001-mvp/tasks.md). O [balanço de 29/12/2026](./docs/status-2026-12-29.md) traz, no topo, o que mudou desde então.
- "med-tracker" é um nome provisório: o **nome comercial ainda não foi decidido**.

## Por onde ler

1. [Constituição](./constitution.md): as regras que valem para tudo.
2. [Especificação do MVP](./specs/001-mvp/spec.md): o que o app faz e o que não faz.
3. [Plano técnico](./specs/001-mvp/plan.md) e [modelo de dados](./specs/001-mvp/data-model.md): como será feito.
4. [Tarefas](./specs/001-mvp/tasks.md): a ordem do trabalho.
5. [Decisões, riscos e glossário](./specs/001-mvp/decisions.md).
6. [CLAUDE.md](./CLAUDE.md): como trabalhar no repositório, inclusive com sessões em paralelo.

## Como rodar

Precisa do Node 22.13 ou mais novo.

```bash
npm ci              # instalar
cp .env.example .env.local   # e preencher; por enquanto, qualquer texto serve
npm run web         # abrir no navegador
npm run build:web   # gerar a versão Web em dist/; o `expo export` direto não lê o .env.local
npm run lint        # regras de código
npm run typecheck   # tipos
npm test            # testes
npm run test:rules  # regras do banco no emulador do Firestore; pede Java 21 ou mais novo
npm run test:e2e:web # versão Web no Chromium, com os emuladores; pede Java 21 e o Playwright (tools/e2e-web)
npm run check:firebase # confere o projeto Firebase de teste (tools/firebase-check)
```

O APK é compilado e testado num emulador, no GitHub: veja [teste no Android](./tools/e2e-android/README.md).

Para publicar em homologação (`staging`) e em produção (`main`), siga o [passo a passo pelo navegador](./docs/primeiro-deploy.md).

Os alertas do `npm audit` estão explicados em [dependências](./docs/dependencias.md).
