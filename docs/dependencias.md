# Dependências e alertas de segurança

**Conferido em 29/12/2026**, com Node 22.24 e npm 10.9. Refazer a cada mudança de dependência: `npm audit`.

## Versões

- **Expo SDK 57**, na correção mais recente (57.0.34), como manda o [plano](../specs/001-mvp/plan.md#1-tecnologia). O SDK 58 já existe. A troca é decisão à parte, porque o código aproveitado do Aferi foi provado no 57.
- React, React Native e bibliotecas nativas seguem a tabela que vem no pacote `expo` (`bundledNativeModules.json`).
- `react-native-reanimated`, `react-native-worklets` e `react-native-gesture-handler` são exigidos pelo Expo Router. Precisam estar declarados na versão do SDK: sem isso, o npm escolhe as mais novas, incompatíveis, e o `npm ci` falha.
- `test-renderer` fica em 1.2.0, a última feita para o React 19.2. As seguintes pedem o 19.3.
- TypeScript 6, Jest 29 e ESLint 9, como no Aferi. O ESLint 9 já não recebe suporte; a troca deve vir junto com a do SDK.
- Só entra o que a tarefa em curso usa. Firebase, Zod e os demais entram com a tarefa que precisar deles.
- **Tema e peças de tela (T-104):** as mesmas bibliotecas do Aferi.
  - `nativewind` 4.2.6 e `tailwindcss` 3.4: classes iguais no Android e na Web. O NativeWind 4 não aceita o Tailwind 4, e o NativeWind 5 ainda não saiu como versão final.
  - `lucide-react-native` e `react-native-svg`: ícones. Cada ícone é importado do próprio arquivo, para não trazer a biblioteca inteira. O da notificação (`assets/notification-icon.png`) é o `pill` da mesma biblioteca, em branco sobre fundo transparente, como o Android pede.
  - `@react-native-async-storage/async-storage`: guarda o tema escolhido, e a sessão do Firebase na T-301.

- **Banco (T-201):**
  - `zod` 4: confere todo dado lido e gravado, e vai para o app.
  - `@firebase/rules-unit-testing` 5 e `firebase-tools` 15, as linhas do Aferi: só para os testes.
  - O `firebase-tools` 16 vai exigir Java 25. O 15 funciona com o Java 21.
- **Domínio da agenda (T-203):** `luxon` 3.7, a mesma linha do Aferi. Faz as contas com fuso e horário de verão, e vai para o app.
- **Login (T-301):**
  - `firebase` 12, a linha do Aferi. O 13 já existe, mas o banco dele declara Node 24.12 ou mais novo, e o projeto usa o 22. As mudanças que quebram código, no 13, são só da parte de inteligência artificial. Trocar junto com o Node.
  - `@react-native-google-signin/google-signin` 16.2, a linha do Aferi. O 17 só muda a parte do iPhone.
- **Cadastro (T-402):** `@react-native-community/datetimepicker` 9.1.0, a versão do SDK 57 e a do Aferi. É o relógio e o calendário do próprio Android. Na Web não entra: o campo é o do navegador.

## Alertas do `npm audit`

São 35 alertas (16 altos, 19 moderados, nenhum crítico).

### Do app e dos testes

São 16 (10 altos, 6 moderados), que vêm de **cinco pacotes**. Os outros onze só dependem deles. Nenhum tem correção dentro do SDK 57, e `npm audit fix --force` trocaria a versão do Expo: **não usar**.

| Pacote | Caminho | Chega ao app? | Situação |
|---|---|---|---|
| `decode-uri-component` 0.2.2 (alto) | `expo-router` → `query-string` | Sim, está no pacote | Um endereço malformado pode travar a função. O Expo Router só usa `query-string` para **montar** endereços; a leitura usa outro código. Na Web, o endereço que prende a função isolada por 11 s abriu em 0,2 s. No emulador Android, com o app fechado e aberto, a tela apareceu no mesmo tempo de um endereço normal (cerca de 2,5 s, contando a leitura da tela). A versão corrigida (0.5.1) tem outro formato de módulo e quebraria o `query-string` 7 |
| `parse5` 7.3.0 (alto) | `jest-expo` → `jsdom` | Não, só testes | Lê apenas HTML dos nossos testes. Sem risco para quem usa o app |
| `minimatch` 10.2.6 (moderado) | `expo` → `@expo/fingerprint` | Não, só ferramenta de build | Lê apenas padrões de arquivo do próprio projeto |
| `domutils` 3.2.2 (alto) e `css-what` 6.2.2 (moderado) | `react-native-svg` → `css-select` | Não | Servem a `react-native-svg/css`, que lê estilos dentro de SVG externo. O app só desenha os próprios ícones e não importa essa parte: o código não aparece nos pacotes gerados da Web e do Android |

`react-native-svg`, `lucide-react-native`, `css-select`, `expo`, `expo-router`, `jest-expo`, `@expo/fingerprint`, `query-string`, `jsdom`, `@types/jsdom` e `jest-environment-jsdom` aparecem na lista só por dependerem desses cinco.

### Das ferramentas do Firebase

São 19 (6 altos, 13 moderados), que chegaram na T-201. **Nenhum entra no app hoje.**

| Pacote | Caminho | Situação |
|---|---|---|
| `@grpc/grpc-js` (alto) | `firebase` → `@firebase/firestore` | Só é usado no Node, ou seja, nos testes, que falam com o emulador neste computador. Na T-301 ele não apareceu nos pacotes da Web e do Android, e na T-303, já com o banco em uso, também não |
| `tar` (alto) | `firebase-tools` | Abre arquivos compactados. Os testes de rules não abrem nenhum |
| `glob`, `uuid`, `@opentelemetry/core` (moderados) | `firebase-tools` | Só ferramenta de linha de comando |

A correção sugerida pelo npm para o `firebase-tools` é voltar para a versão 13. Os demais nomes da lista só dependem desses cinco.
