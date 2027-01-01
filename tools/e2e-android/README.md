# Teste no emulador Android

Compila o APK, instala em oito emuladores e confere, só com `adb`: cada um dos três grupos abaixo roda no Android 14 e no Android 10, o mais antigo que o app promete. O das telas ocupa dois em cada versão, um por formato.

O Android 10 não tem permissão de notificações (veio no 13) nem de alarmes (veio no 12). Nele, os testes conferem que os avisos já vêm permitidos e exatos, e que bloqueá-los nas configurações aparece em Hoje.

`e2e.mjs`, o app:

- a entrada: sem os serviços do Google, sem internet e com a conta de teste;
- a autorização: sem internet e com ela, até a apresentação e o app;
- a conta continua depois de fechar o app: com rede, com o servidor mudo e sem rede;
- um cadastro feito sem internet, pela tela e pelo relógio do Android, sobrevive ao fechamento do app, sobe uma vez e depois aparece sem internet;
- mexer num remédio, sair pelo botão Voltar e abrir outro não mistura os dados, e encerrar vale só para ele;
- apagar um remédio não apaga nada sem internet; com ela, tira tudo do servidor, e uma exclusão interrompida continua ao abrir;
- exportar entrega o arquivo pronto à lista de destinos do Android, e a cópia do app some; sem internet, o aviso vem antes;
- com um ano de histórico (2.912 doses) e os lembretes ligados, salvar uma dose não trava a tela por mais de 0,5 s;
- a cópia de um celular para outro, simulada com o transporte de teste do Android, não leva nada do app;
- sair fecha a conta, e dá para entrar de novo sem reabrir o app;
- excluir a conta não apaga nada sem internet; com ela, apaga tudo, no servidor e no aparelho, e entrar de novo começa do zero;
- nada da conta vai para o log do aparelho;
- um endereço malformado não trava o app;
- as peças de tela: alvos de 48 dp, tema, relógio e botões do sistema, teclado e botão Voltar no diálogo;
- com a letra no máximo e 360 dp de largura, um diálogo ainda pode ser confirmado e um remédio, cadastrado;
- o relógio e o calendário do Android abrem no tema escolhido no app, mesmo diferente do tema do aparelho.

`app-reminders.mjs`, os lembretes com o app de verdade, numa instalação sem nenhuma permissão:

- o convite pede a permissão só depois do toque; negada, Hoje diz que nada vai tocar e leva a ela, pela pergunta ou pelas configurações do Android;
- sem a permissão de alarmes, eles são inexatos, e Ajustes diz; dada, passam a exatos;
- mudar de fuso com o app aberto muda a hora da tela e dos avisos, e a explicação aparece uma vez;
- sem os nomes, o aviso diz só a hora; desligados os lembretes, nada fica agendado;
- a dose já registrada não avisa; de duas, o aviso cita só a que falta; apagar o registro devolve o aviso; registrar pelo app o tira da barra;
- um aviso por horário, com todos os remédios; oito semanas sem abrir o app, o contínuo toca e o último com data pede para abrir;
- lista ainda não carregada não apaga avisos: sem internet, com a cópia do aparelho e sem ela;
- tocar no aviso abre as doses do horário, e mais um toque registra, com o app aberto, em segundo plano, encerrado, encerrado depois de um link ou com a tela recriada; no dia seguinte, mostra as de ontem;
- o aviso aparece com o app aberto, e os alarmes voltam depois de uma parada forçada;
- sair da conta tira os avisos da agenda e da barra.

`screens.mjs`, todas as telas e perguntas do app:

- em pé, com o tema escuro, e com o celular deitado, com o tema claro; nos dois, com a letra no máximo e 360 dp na menor medida: nada sai para os lados, e o que se toca tem 48 dp; tela nova sem medida reprova;
- girar o celular no meio do cadastro não perde o que foi escrito, e o teclado deitado não cobre o campo.

`reminders.mjs`, a parte nativa dos lembretes, com o app fechado:

- adiar funciona por horário, quantas vezes for preciso, sem abrir o app;
- registrar as doses de um horário cala o aviso dele, o adiado e o que se repete numa viagem para oeste;
- um aviso entregue depois da meia-noite é da dose de ontem;
- a agenda segue a hora local depois de mudar o fuso, atualizar o app e reiniciar o celular, com 400 avisos.

Os dois de lembretes adiantam o relógio em vez de esperar: não medem o atraso por economia de energia.

O login e o banco são os emuladores do Firebase: veja [app ligado aos emuladores](../emulators/README.md).

Roda no GitHub, em [`android.yml`](../../.github/workflows/android.yml): quando muda a parte nativa, o login, a gravação sem internet ou o próprio teste, ou à mão, pela aba Actions. As capturas ficam anexadas à execução por 7 dias.

`mostruario.tsx` reúne todas as peças, e `avisos.tsx` agenda o que o teste pede. O workflow as copia para `app/` **só no APK de teste**; o app não tem essas telas.

O emulador não substitui um aparelho: TalkBack, economia de bateria e mudanças do fabricante ficam para o roteiro em celular.
