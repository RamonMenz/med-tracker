# App ligado aos emuladores

Os testes de ponta a ponta usam o app de verdade. O `metro.config.js` desta pasta troca só dois arquivos em cada plataforma:

- **a abertura do Firebase**, que passa a apontar para os emuladores de login e do banco;
- **a janela do Google**, que exige internet: a conta de teste vai direto ao emulador.

A janela do Google na Web e a tela dele no Android ficam sem cobertura aqui. O que o app faz com cada resposta delas está em `__tests__/features/auth/`, e o login real é conferido no aparelho (T-302).
