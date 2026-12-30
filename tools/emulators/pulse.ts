const BEAT_MS = 20;
const LEAST_REPORTED_MS = 100;

/** Escreve no log do aparelho cada vez que o app passou um tempo sem atender toques. */
export function reportStalls(): void {
  let last = performance.now();
  setInterval(() => {
    const now = performance.now();
    const stall = Math.round(now - last - BEAT_MS);
    last = now;
    // eslint-disable-next-line no-console -- só existe no APK de teste; é como a medida sai do aparelho.
    if (stall >= LEAST_REPORTED_MS) console.log(`travada de ${stall} ms`);
  }, BEAT_MS);
}
