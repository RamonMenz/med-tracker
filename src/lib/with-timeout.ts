/** Depois disto, a tela diz que o servidor não respondeu. */
export const SERVER_TIMEOUT_MS = 10_000;

/** Com sinal fraco, o Firestore pode esperar sem fim. Vencido o prazo, falha com o código `timeout`. */
export function withTimeout<T>(operation: Promise<T>, milliseconds = SERVER_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error('O servidor não respondeu.'), { code: 'timeout' })),
      milliseconds,
    );
  });
  return Promise.race([operation, deadline]).finally(() => clearTimeout(timer));
}
