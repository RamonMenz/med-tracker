import { renderRouter, screen } from 'expo-router/testing-library';

test('o app abre na tela inicial', async () => {
  await renderRouter('./app');

  expect(screen.getByRole('header', { name: 'App em construção' })).toBeOnTheScreen();
});
