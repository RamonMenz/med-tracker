module.exports = {
  preset: 'jest-expo',
  // O primeiro teste de tela paga a transformação dos módulos, com o cache sempre frio no CI.
  testTimeout: 20000,
};
