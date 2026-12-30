# Teste no emulador Android

Compila o APK, instala num emulador (Android 14) e confere, só com `adb`:

- a entrada: sem os serviços do Google, sem internet e com a conta de teste;
- a autorização: sem internet e com ela, até a apresentação e o app;
- a conta continua depois de fechar o app: com rede, com o servidor mudo e sem rede;
- um cadastro feito sem internet, pela tela e pelo relógio do Android, sobrevive ao fechamento do app, sobe uma vez e depois aparece sem internet;
- mexer num remédio, sair pelo botão Voltar e abrir outro não mistura os dados, e encerrar vale só para ele;
- apagar um remédio não apaga nada sem internet; com ela, tira tudo do servidor, e uma exclusão interrompida continua ao abrir;
- exportar entrega o arquivo pronto à lista de destinos do Android, e a cópia do app some; sem internet, o aviso vem antes;
- com um ano de histórico (2.912 doses), salvar uma dose não trava a tela por mais de 0,5 s;
- a cópia de um celular para outro, simulada com o transporte de teste do Android, não leva nada do app;
- sair fecha a conta, e dá para entrar de novo sem reabrir o app;
- excluir a conta não apaga nada sem internet; com ela, apaga tudo, no servidor e no aparelho, e entrar de novo começa do zero;
- nada da conta vai para o log do aparelho;
- um endereço malformado não trava o app;
- as peças de tela: alvos de 48 dp, tema, relógio e botões do sistema, teclado e botão Voltar no diálogo;
- com a letra no máximo e 360 dp de largura, um diálogo ainda pode ser confirmado e um remédio, cadastrado;
- o relógio e o calendário do Android abrem no tema escolhido no app, mesmo diferente do tema do aparelho.

O login e o banco são os emuladores do Firebase: veja [app ligado aos emuladores](../emulators/README.md).

Roda no GitHub, em [`android.yml`](../../.github/workflows/android.yml): quando muda a parte nativa, o login, a gravação sem internet ou o próprio teste, ou à mão, pela aba Actions. As capturas ficam anexadas à execução por 7 dias.

`mostruario.tsx` reúne todas as peças. O workflow a copia para `app/` **só no APK de teste**; o app não tem essa tela.

O emulador não substitui um aparelho: TalkBack, economia de bateria e mudanças do fabricante ficam para o roteiro em celular.
