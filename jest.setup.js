/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Módulo nativo do app: não existe no Jest. No Android, quem o confere é tools/e2e-android.
jest.mock('./src/components/ui/navigation-bar', () => ({ applyNavigationBarTheme: jest.fn(async () => undefined) }));

// Os testes não falam com o Firebase. A abertura real é testada em __tests__/services.
jest.mock('./src/services/firebase', () => ({
  auth: {},
  currentFirestore: jest.fn(() => ({})),
  replaceFirestore: jest.fn(async () => undefined),
}));
