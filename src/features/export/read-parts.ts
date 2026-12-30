import { listenToOlderDoses } from '@/features/doses/doses.repo';
import type { HistoryPart } from '@/features/doses/history-days';
import { type Doses, listenWhenReady } from '@/features/doses/listen-when-ready';
import { SERVER_TIMEOUT_MS } from '@/lib/with-timeout';

const hasAnswer = ({ list, hasFailed }: Doses) => hasFailed || list?.isConfirmed === true;

/**
 * Lê as partes uma vez só. Entrega quando o servidor respondeu a todas, ou com o que o aparelho tem se ele passar
 * 10 s sem responder a nenhuma: um histórico longo pode demorar mais que isso. Devolve como desistir.
 */
export function readParts(uid: string, parts: HistoryPart[], onDone: (answers: Doses[]) => void): () => void {
  const answers = parts.map((): Doses => ({ list: null, hasFailed: false }));
  let isOver = false;
  let timer: ReturnType<typeof setTimeout>;

  const receive = (index: number, change: Partial<Doses>) => {
    const last = answers[index];
    if (isOver || last === undefined || hasAnswer(last)) return;
    const next = { ...last, ...change };
    answers[index] = next;
    if (answers.every(hasAnswer)) finish();
    else if (hasAnswer(next)) restartTimer();
  };
  const stops = parts.map(({ from, to }, index) =>
    listenWhenReady(
      uid,
      (onList, onError) => listenToOlderDoses(uid, { from, to }, onList, onError),
      (list) => receive(index, { list }),
      () => receive(index, { hasFailed: true }),
    ),
  );
  const stop = () => {
    isOver = true;
    clearTimeout(timer);
    for (const stopPart of stops) stopPart();
  };
  const finish = () => {
    stop();
    onDone(answers);
  };
  const restartTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(finish, SERVER_TIMEOUT_MS);
  };
  restartTimer();
  return stop;
}
