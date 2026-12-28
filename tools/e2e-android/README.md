# Teste no emulador Android

Compila o APK, instala num emulador (Android 14) e confere, só com `adb`:

- a entrada: sem os serviços do Google, sem internet e com a conta de teste;
- a autorização: sem internet e com ela, até a apresentação e o app;
- a conta continua depois de fechar o app: com rede, com o servidor mudo e sem rede;
- sair fecha a conta, e dá para entrar de novo sem reabrir o app;
- excluir a conta não apaga nada sem internet; com ela, apaga tudo, e entrar de novo começa do zero;
- nada da conta vai para o log do aparelho;
- um endereço malformado não trava o app;
- as peças de tela: alvos de 48 dp, tema, relógio e botões do sistema, teclado e botão Voltar no diálogo;
- com a letra no máximo e 360 dp de largura, um diálogo ainda pode ser confirmado.

O login e o banco são os emuladores do Firebase: veja [app ligado aos emuladores](../emulators/README.md).

Roda no GitHub, em [`android.yml`](../../.github/workflows/android.yml): quando muda a parte nativa, o login ou o próprio teste, ou à mão, pela aba Actions. As capturas ficam anexadas à execução por 7 dias.

`mostruario.tsx` reúne todas as peças. O workflow o copia para `app/` **só no APK de teste**; o app não tem essa tela.

O emulador não substitui um aparelho: TalkBack, economia de bateria e mudanças do fabricante ficam para o roteiro em celular.
