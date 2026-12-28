import { colors, type ColorScheme } from '@/theme/colors';
import { tokens } from '@/theme/tokens';

/** WCAG AA. Texto grande também usa 4,5. */
const TEXT = 4.5;
/** Ícone, contorno de campo ou botão, chave ligada. */
const CONTROL = 3;

type Rgb = number[];
type Token = keyof (typeof colors)[ColorScheme];
type Pair = [foreground: Token, background: Token, minimum: number];

const rgb = (hex: string): Rgb => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(a: Rgb, b: Rgb): number {
  const [darker, lighter] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

const onBackgrounds = (foreground: Token, minimum: number): Pair[] => [
  [foreground, 'bg', minimum],
  [foreground, 'surface', minimum],
];

const PAIRS: Pair[] = [
  ...onBackgrounds('text', TEXT),
  ...onBackgrounds('muted', TEXT),
  ...onBackgrounds('primary', TEXT),
  ...onBackgrounds('notice', TEXT),
  ...onBackgrounds('success', TEXT),
  ...onBackgrounds('danger', TEXT),
  ...onBackgrounds('controlBorder', CONTROL),
  ...onBackgrounds('switchTrackOn', CONTROL),
  ['text', 'primaryTint', TEXT],
  ['muted', 'primaryTint', TEXT],
  ['primary', 'primaryTint', TEXT],
  ['primaryFg', 'primary', TEXT],
  ['dangerFg', 'danger', TEXT],
  ['disabledFg', 'disabledBg', TEXT],
  ['switchThumb', 'switchTrackOn', CONTROL],
  ['switchThumb', 'controlBorder', CONTROL],
];

/** O botão pressionado se mistura com o que está atrás dele. */
const PRESSED: Pair[] = [
  ['primaryFg', 'primary', TEXT],
  ['dangerFg', 'danger', TEXT],
  ['text', 'surface', TEXT],
  ['controlBorder', 'surface', CONTROL],
];

describe.each(['light', 'dark'] as const)('tema %s', (scheme) => {
  const palette = colors[scheme];

  test.each(PAIRS)('%s sobre %s ≥ %d:1', (foreground, background, minimum) => {
    expect(contrast(rgb(palette[foreground]), rgb(palette[background]))).toBeGreaterThanOrEqual(minimum);
  });

  test.each(PRESSED)('pressionado: %s sobre %s ≥ %d:1', (foreground, background, minimum) => {
    for (const behind of ['bg', 'surface'] as const) {
      const pressed = (token: Token): Rgb =>
        rgb(palette[token]).map(
          (channel, index) => channel * tokens.pressedOpacity + rgb(palette[behind])[index] * (1 - tokens.pressedOpacity),
        );
      expect(contrast(pressed(foreground), pressed(background))).toBeGreaterThanOrEqual(minimum);
    }
  });

  test('ghost pressionado: primary sobre os fundos', () => {
    for (const behind of ['bg', 'surface'] as const) {
      const color = rgb(palette.primary).map(
        (channel, index) => channel * tokens.pressedOpacity + rgb(palette[behind])[index] * (1 - tokens.pressedOpacity),
      );
      expect(contrast(color, rgb(palette[behind]))).toBeGreaterThanOrEqual(TEXT);
    }
  });
});

// Conferido contra a calculadora do WCAG: preto no branco dá 21, e #767676 é o cinza-limite de 4,5.
test('a conta de contraste está certa', () => {
  expect(contrast(rgb('#000000'), rgb('#FFFFFF'))).toBeCloseTo(21, 5);
  expect(contrast(rgb('#767676'), rgb('#FFFFFF'))).toBeCloseTo(4.54, 2);
});
