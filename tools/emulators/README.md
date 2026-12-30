# App ligado aos emuladores

Os testes de ponta a ponta usam o app de verdade. O `metro.config.js` desta pasta troca só dois arquivos em cada plataforma:

- **a abertura do Firebase**, que passa a apontar para os emuladores de login e do banco;
- **a janela do Google**, que exige internet: a conta de teste vai direto ao emulador.

No Android, `pulse.ts` ainda escreve no log cada vez que o app passa mais de 0,1 s sem atender toques. É como o teste mede a RNF-07.

**O emulador do banco reenvia tudo a cada gravação.** Ele manda `RESET` para cada escuta e, em seguida, todos os documentos dela, mesmo os que não mudaram. Acontece só com o SDK, sem o app (visto no `cloud-firestore-emulator` 1.22.0). O servidor de verdade manda o que mudou: é assim que ele [cobra as leituras](https://cloud.google.com/firestore/pricing). Por isso, com um ano aberto, a medida que vale é a feita com o servidor calado.

A janela do Google na Web e a tela dele no Android ficam sem cobertura aqui. O que o app faz com cada resposta delas está em `__tests__/features/auth/`, e o login real é conferido no aparelho (T-302).
