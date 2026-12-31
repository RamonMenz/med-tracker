# Conferência do Firebase de teste

Confere no Firebase real o que o emulador não prova (T-704):

- o Histórico com o filtro de um remédio encontra o índice publicado;
- a mesma dose criada em dois aparelhos **ao mesmo tempo**, 300 vezes, tem sempre um registro aceito e um recusado.

**Sem computador:** a prévia da Vercel já traz a página, em `/conferencia/index.html` ([passo a passo](../../docs/primeiro-deploy.md)). O que segue é para rodá-la no próprio computador.

Fica fora do app e da produção. Usa a sua conta Google, porque as regras não aceitam outro tipo de login.

## Antes

1. Projeto de teste criado, com o login do Google ativo e `localhost` em **Authentication > Settings > Authorized domains** (T-003).
2. `.env.local` preenchido com os valores desse projeto. O `.env.example` diz onde achar cada um.
3. Regras e índice publicados, com o índice já ativo (T-205):

   ```bash
   npx firebase login
   npx firebase deploy --only firestore:rules,firestore:indexes --project ID_DO_PROJETO_DE_TESTE
   ```

## Usar

```bash
npm ci
npm run check:firebase
```

1. Abra `http://localhost:8097` no Chrome e confira o nome do projeto: precisa ser o de **teste**.
2. Toque em **Entrar com o Google e conferir** e espere, com a aba à vista e o app fechado.
3. Faça **três vezes**: um defeito raro pode não aparecer numa só. No emulador, de três rodadas, uma não mostrou o defeito que ele tem.
4. Copie os resultados. Eles não levam conta, e-mail nem nome do projeto.

A página grava um remédio e 301 doses de mentira na sua conta e apaga tudo no fim. Se for fechada antes, abra de novo e confira outra vez: ela começa apagando o que sobrou.

## Ler o resultado

| Linha | O que quer dizer |
|---|---|
| Criação ao mesmo tempo: PASSOU | Uma aceita e uma recusada em todas, e ficou no banco a aceita |
| Criação ao mesmo tempo: FALHOU | O número de "as duas aceitas" diz quantas vezes o último registro tomou o lugar do primeiro |
| INCONCLUSIVO | Um aparelho venceu quase sempre: os pedidos não chegaram juntos. Repita |
| Filtro por remédio: FALHOU | O índice falta ou ainda está sendo criado |

Para testar a própria página, sem projeto real: `npx firebase emulators:exec --only auth,firestore --project demo-med-tracker "npm run check:firebase"`. No emulador, "as duas aceitas" pode passar de zero, e o filtro sempre passa, porque ele não acusa índice faltando.
