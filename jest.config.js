const preset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // Os ícones e o Firebase são publicados como módulos ES, que o Jest não lê sem passar pelo Babel.
  transform: {
    '^.+\\.mjs$': 'babel-jest',
    '^.+\\.css$': 'jest-expo/src/preset/assetFileTransformer.js',
  },
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) =>
    pattern.replace('(?!(', '(?!(lucide-react-native|firebase|@firebase|'),
  ),
  // `tests/` precisa do emulador do Firestore e tem configuração própria (jest.rules.config.js).
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/'],
  // O primeiro teste de tela paga a transformação dos módulos, com o cache sempre frio no CI.
  testTimeout: 20000,
};
