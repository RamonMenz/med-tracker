import { colors } from '@/theme/colors';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { COLORS } = require('../tools/with-picker-colors');

test('o relógio e o calendário do Android usam as cores do tema', () => {
  const expected = ({ primary, surface }: { primary: string; surface: string }) => ({ picker_accent: primary, picker_background: surface });
  expect(COLORS).toEqual({ light: expected(colors.light), dark: expected(colors.dark) });
});
