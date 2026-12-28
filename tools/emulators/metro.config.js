// Configuração do Metro só para os testes de ponta a ponta: o app de verdade, com dois arquivos trocados por
// plataforma (ver README.md). Usada por EXPO_OVERRIDE_METRO_CONFIG; o pacote do produto nunca passa por aqui.
const path = require('node:path');

const config = require('../../metro.config.js');

const root = path.resolve(__dirname, '../..');
const REPLACEMENTS = new Map(
  ['native', 'web'].flatMap((platform) => [
    [`src/services/firebase/firebase.${platform}.ts`, `firebase.${platform}.ts`],
    [`src/features/auth/signInWithGoogle.${platform}.ts`, `google.${platform}.ts`],
  ]).map(([original, replacement]) => [path.join(root, original), path.join(__dirname, replacement)]),
);

// Sem cache: a configuração de mentira fica dentro dos módulos e não pode sobrar para o pacote do produto.
config.cacheStores = [];

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolution = (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
  // Os substitutos importam o arquivo de verdade.
  if (resolution.type !== 'sourceFile' || context.originModulePath.startsWith(__dirname + path.sep)) return resolution;
  const filePath = REPLACEMENTS.get(resolution.filePath);
  return filePath ? { type: 'sourceFile', filePath } : resolution;
};

module.exports = config;
