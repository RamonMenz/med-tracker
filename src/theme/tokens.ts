/** Medidas usadas fora das classes do NativeWind. As demais ficam nas próprias peças. */
export const tokens = {
  spacing: { lg: 16, xl: 24 },
  /** O contraste do botão pressionado é conferido com esta opacidade. */
  pressedOpacity: 0.95,
  /** Em telas largas, o conteúdo fica numa coluna no centro em vez de se esticar. */
  page: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  screen: { flexGrow: 1, padding: 16, gap: 16 },
} as const;
