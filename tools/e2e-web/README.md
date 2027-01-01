# Teste da versão Web

```bash
npm run test:e2e:web
```

Gera a versão Web, abre no Chromium e confere, contra os emuladores de login e do banco, com as rules de verdade:

- sem internet, entrar diz que falta conexão; com ela, a conta continua depois de fechar a página;
- nenhum endereço abre antes da autorização, que fica gravada com a hora do servidor; sem rede, ela não fica na fila;
- sem resposta do banco ao entrar, o app diz isso e segue quando ele volta;
- sair avisa do que não foi enviado e não deixa dado da conta no navegador, nem com duas abas abertas;
- o cadastro de remédios: horários e dias, a cada 8 horas, começo, fim e "se necessário", pelo teclado, sem internet e com zoom de 200% numa tela de 360 px;
- mudar, encerrar e retomar um remédio, também sem internet: abrir dois seguidos não mistura os dados, a escolha entre agora e amanhã não vem marcada, e a agenda antiga fica como era;
- apagar um remédio com mais de 500 doses: diz quantas são, não apaga nada sem internet, continua ao abrir se parar no meio, não toca nos outros, e a mudança atrasada de outro aparelho é recusada com explicação;
- excluir a conta não apaga nada sem internet, continua depois de interrompida e não deixa nada no banco, no login nem no navegador; o registro atrasado de outro aparelho é recusado;
- quem entrou há mais tempo confirma a identidade antes, e quem não autoriza também pode excluir;
- todas as telas e perguntas do app cabem e se tocam em cinco formatos: em pé (360 × 740), deitado (740 × 360), os dois com zoom de 200%, e no computador (1280 × 800). Cada botão ou campo precisa de 48 × 48 px livres, descontado o que o corta ou cobre. Uma tela nova em `app/` que não entre nesta volta reprova o teste;
- com os servidores fora do ar ou mudos, o app abre em até 10 s, na mesma conta;
- com eles mudos, autorizar, registrar, exportar, apagar um remédio, excluir a conta e sair respondem na tela, e nada do que foi recusado acontece depois;
- fechada e reaberta sem internet, a página abre na mesma conta, e só arquivos do app ficam guardados;
- o app guardado cede à versão nova, resiste a uma publicação pela metade, a sinal fraco e a um navegador sem espaço;
- nenhum pedido sai do computador, fora uma imagem vazia do Google com que o SDK confere se há internet, nenhum erro fica sem tratamento e nada da conta vai para o console.

Precisa do pacote `playwright` com um Chromium, que não é dependência do projeto: `npm install --global playwright` e `playwright install chromium`, com `NODE_PATH` apontando para `npm root -g`. Pede também Java 21 ou mais novo, e as portas 8080 e 9099 livres.

Como o app chega aos emuladores: veja [app ligado aos emuladores](../emulators/README.md).
