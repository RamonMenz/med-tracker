const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const FIREBASE = {
  group: ['firebase', 'firebase/*', '@firebase/*', '@/services/*'],
  message: 'Rotas não falam com o Firebase: use um hook de src/features (constituição §4.3).',
};

const NOT_PURE = {
  group: ['react', 'react-*', 'expo', 'expo-*', 'firebase', 'firebase/*', '@firebase/*', '@/features/*', '@/services/*', '@/components/*'],
  message: 'src/domain é puro: sem React, sem Expo e sem acesso a dados (constituição §4.6).',
};

const SYSTEM_SCHEME = {
  name: 'react-native',
  importNames: ['useColorScheme'],
  message: 'Só enxerga o tema do aparelho, não o escolhido no app: use @/theme/useColorScheme.',
};

module.exports = defineConfig([
  globalIgnores(['dist/**', 'coverage/**', 'android/**', 'ios/**', '.expo/**']),
  expoConfig,
  {
    settings: {
      'import/resolver': {
        typescript: { alwaysTryTypes: true, extensions: ['.ts', '.tsx', '.native.ts', '.native.tsx', '.js', '.json', '.d.ts'] },
      },
    },
    rules: {
      'no-console': 'error',
      'no-restricted-imports': ['error', { paths: [SYSTEM_SCHEME] }],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-expect-error': 'allow-with-description' },
      ],
    },
  },
  {
    // Roda no Node, fora do pacote do app: a leitura dinâmica de variáveis funciona aqui.
    files: ['app.config.ts'],
    rules: { 'expo/no-dynamic-env-var': 'off' },
  },
  {
    // Roda no navegador, fora da página (service worker).
    files: ['public/app-sw.js'],
    languageOptions: { globals: { self: 'readonly', caches: 'readonly' } },
  },
  {
    files: ['app/**'],
    rules: { 'no-restricted-imports': ['error', { paths: [SYSTEM_SCHEME], patterns: [FIREBASE] }] },
  },
  {
    // O modo automático precisa saber o tema do aparelho.
    files: ['src/features/theme/useApplyThemePreference.web.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['src/domain/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NOT_PURE] }] },
  },
]);
