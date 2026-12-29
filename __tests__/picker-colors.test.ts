import { colors } from '@/theme/colors';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ACCENT } = require('../tools/with-picker-colors');

test('o relógio e o calendário do Android usam o azul do tema', () => {
  expect(ACCENT).toEqual({ light: colors.light.primary, dark: colors.dark.primary });
});
