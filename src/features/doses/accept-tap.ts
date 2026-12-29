const REPEATED_TAP_MS = 1000;

let lastTap = -Infinity;

/**
 * `false` para um toque logo depois de outro. Registrada a dose, os botões dela somem, e o toque repetido cairia no
 * botão que subiu para o lugar: outro remédio. Vale para a tela inteira. Mudar o relógio do aparelho não interfere.
 */
export function acceptTap(): boolean {
  const now = performance.now();
  if (now - lastTap < REPEATED_TAP_MS) return false;
  lastTap = now;
  return true;
}
