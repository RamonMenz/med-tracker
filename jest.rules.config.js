// Testes que precisam do emulador do Firestore: `npm run test:rules`.
// Sem o preset do jest-expo: ele troca o `fetch`, e as ferramentas do Firebase não acham o emulador (visto no Aferi).
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
  transformIgnorePatterns: ['/node_modules/(?!(firebase|@firebase)/)'],
  moduleNameMapper: {
    // O armazenamento do celular. Fica só na memória do teste, que decide quando ele falha.
    '^\\./device-storage$': '<rootDir>/tests/support/device-storage.ts',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  globals: { __DEV__: true },
  testTimeout: 20000,
};
