// Erros de propósito, um por verificação. O commit seguinte remove este arquivo.
test('prova de que o CI reprova', () => {
  console.log('erro de lint');
  const erroDeTipo: string = 1;
  expect(erroDeTipo).toBe(2);
});
