// Testes que precisam do emulador do Firestore: `npm run test:rules`.
// Sem o preset do jest-expo: ele troca o `fetch`, e as ferramentas do Firebase não acham o emulador (visto no Aferi).
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
  transformIgnorePatterns: ['/node_modules/(?!(firebase|@firebase)/)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testTimeout: 20000,
};
