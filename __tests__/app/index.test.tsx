import { renderRouter, screen } from 'expo-router/testing-library';

import { auditAccessibility } from '../../test-utils/audit-accessibility';

test('o app abre na tela inicial', async () => {
  const result = await renderRouter('./app');

  expect(screen.getByRole('header', { name: 'App em construção' })).toBeOnTheScreen();
  expect(auditAccessibility(result)).toEqual([]);
});
