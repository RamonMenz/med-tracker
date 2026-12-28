# Teste da versão Web

```bash
npm run test:e2e:web
```

Gera a versão Web, abre no Chromium e confere, contra o emulador de login do Firebase:

- sem internet, entrar diz que falta conexão; com ela, a conta continua depois de fechar a página;
- com o servidor de login fora do ar ou mudo, o app abre em até 10 s, na mesma conta;
- fechada e reaberta sem internet, a página abre na mesma conta, e só arquivos do app ficam guardados;
- o app guardado cede à versão nova, resiste a uma publicação pela metade, a sinal fraco e a um navegador sem espaço;
- nenhum pedido sai do computador e nenhum erro fica sem tratamento.

Precisa do pacote `playwright` com um Chromium, que não é dependência do projeto: `npm install --global playwright` e `playwright install chromium`, com `NODE_PATH` apontando para `npm root -g`. A porta 9099 precisa estar livre.

O login passa pelo emulador: veja [app ligado aos emuladores](../emulators/README.md).
