/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Módulo nativo do app: não existe no Jest. No Android, quem o confere é tools/e2e-android.
jest.mock('./src/components/ui/window-theme', () => ({ applyWindowTheme: jest.fn(async () => undefined) }));

// Os testes não falam com o Firebase. A abertura real é testada em __tests__/services.
jest.mock('./src/services/firebase', () => ({
  auth: {},
  currentFirestore: jest.fn(() => ({})),
  replaceFirestore: jest.fn(async () => undefined),
}));

// Arquivos e compartilhamento do aparelho. A versão do Android é testada em __tests__/lib.
jest.mock('./src/lib/file', () => ({
  SAVED_MESSAGE: null,
  saveCsv: jest.fn(async () => undefined),
  clearSavedCsv: jest.fn(async () => undefined),
}));

// Módulo nativo: não existe no Jest. Quem testa a entrada pelo Google define as respostas.
jest.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {} }));

// Todas as telas ficam dentro do provider da exclusão. O repositório é testado em tests/, contra o emulador.
jest.mock('./src/features/account-deletion/account-deletion.repo', () => ({
  watchDeletionMarker: jest.fn(() => () => undefined),
  markForDeletion: jest.fn(async () => undefined),
  eraseStep: jest.fn(async () => undefined),
}));

// A área (app) inteira fica dentro dos providers de remédios e de doses. Os repositórios e a fila são testados em tests/.
jest.mock('./src/features/medications/medications.repo', () => ({
  listenToMedications: jest.fn(() => () => undefined),
  addMedication: jest.fn(async () => 'novo'),
  changeMedication: jest.fn(async () => undefined),
}));
jest.mock('./src/features/offline/unsent-writes', () => ({
  resumeUnsentWrites: jest.fn(async () => undefined),
  watchRefusals: jest.fn(() => () => undefined),
  settleAnsweredWrites: jest.fn(async () => undefined),
  readUnsentCollections: jest.fn(async () => null),
}));
jest.mock('./src/features/doses/doses.repo', () => ({
  listenToDoses: jest.fn(() => () => undefined),
  listenToOlderDoses: jest.fn(() => () => undefined),
  newDoseId: jest.fn(() => 'nova'),
  recordDose: jest.fn(async () => undefined),
  correctDose: jest.fn(async () => undefined),
  eraseDose: jest.fn(async () => undefined),
}));
jest.mock('./src/features/medications/medication-deletion.repo', () => ({
  countDoses: jest.fn(async () => 0),
  canMarkForDeletion: jest.fn(async () => true),
  markForDeletion: jest.fn(async () => undefined),
  eraseMarkedMedication: jest.fn(async () => undefined),
}));

// Os avisos do Android. A versão de verdade é testada em __tests__/features/reminders e, no emulador, em tools/e2e-android.
jest.mock('./src/features/reminders/device-reminders', () => ({
  HAS_REMINDERS: true,
  syncDeviceReminders: jest.fn(async () => undefined),
  clearDeviceReminders: jest.fn(async () => undefined),
  useTappedReminder: jest.fn(() => null),
  forgetTappedReminder: jest.fn(),
}));

// As permissões do Android. A versão de verdade é testada em __tests__/features/reminders.
jest.mock('./src/features/reminders/reminder-access', () => ({
  readReminderAccess: jest.fn(async () => ({ isBlocked: false, canBeLate: false })),
  askToNotify: jest.fn(async () => true),
  allowNotifications: jest.fn(async () => undefined),
  allowExactAlarms: jest.fn(async () => undefined),
}));
