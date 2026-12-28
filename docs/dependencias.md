# Dependências e alertas de segurança

**Conferido em 28/12/2026**, com Node 22.24 e npm 10.9. Refazer a cada mudança de dependência: `npm audit`.

## Versões

- **Expo SDK 57**, na correção mais recente (57.0.34), como manda o [plano](../specs/001-mvp/plan.md#1-tecnologia). O SDK 58 já existe. A troca é decisão à parte, porque o código aproveitado do Aferi foi provado no 57.
- React, React Native e bibliotecas nativas seguem a tabela que vem no pacote `expo` (`bundledNativeModules.json`).
- `react-native-reanimated`, `react-native-worklets` e `react-native-gesture-handler` são exigidos pelo Expo Router. Precisam estar declarados na versão do SDK: sem isso, o npm escolhe as mais novas, incompatíveis, e o `npm ci` falha.
- `test-renderer` fica em 1.2.0, a última feita para o React 19.2. As seguintes pedem o 19.3.
- TypeScript 6, Jest 29 e ESLint 9, como no Aferi. O ESLint 9 já não recebe suporte; a troca deve vir junto com a do SDK.
- Só entrou o que a fundação usa. Firebase, Zod, NativeWind e os demais entram com a tarefa que precisar deles.

## Alertas do `npm audit`

São 11 alertas (8 altos, 3 moderados, nenhum crítico), que vêm de **três pacotes**. Os outros oito só dependem deles. Nenhum tem correção dentro do SDK 57, e `npm audit fix --force` trocaria a versão do Expo: **não usar**.

| Pacote | Caminho | Chega ao app? | Situação |
|---|---|---|---|
| `decode-uri-component` 0.2.2 (alto) | `expo-router` → `query-string` | Sim, está no pacote | Um endereço malformado pode travar a função. O Expo Router só usa `query-string` para **montar** endereços; a leitura usa outro código. Na Web, o endereço que prende a função isolada por 11 s abriu em 0,2 s. **Falta conferir no Android** (T-105). A versão corrigida (0.5.1) tem outro formato de módulo e quebraria o `query-string` 7 |
| `parse5` 7.3.0 (alto) | `jest-expo` → `jsdom` | Não, só testes | Lê apenas HTML dos nossos testes. Sem risco para quem usa o app |
| `minimatch` 10.2.6 (moderado) | `expo` → `@expo/fingerprint` | Não, só ferramenta de build | Lê apenas padrões de arquivo do próprio projeto |

`expo`, `expo-router`, `jest-expo`, `@expo/fingerprint`, `query-string`, `jsdom`, `@types/jsdom` e `jest-environment-jsdom` aparecem na lista só por dependerem desses três.
