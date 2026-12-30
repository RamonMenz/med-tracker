import { type DosesList, listenToOlderDoses } from '@/features/doses/doses.repo';
import { readParts } from '@/features/export/read-parts';
import { SERVER_TIMEOUT_MS } from '@/lib/with-timeout';

import { doses } from '../../../test-utils/today';

const PARTS = [{ from: '2026-12-01', to: null }, { from: '2026-11-01', to: '2026-11-30' }];
const device = (list: DosesList) => ({ ...list, isConfirmed: false });
const stop = jest.fn();
const answer = (index: number, list: DosesList) => jest.mocked(listenToOlderDoses).mock.calls[index]?.[2](list);
const refuse = (index: number) => jest.mocked(listenToOlderDoses).mock.calls[index]?.[3](new Error('texto interno'));

async function read() {
  const onDone = jest.fn();
  const cancel = readParts('pessoa', PARTS, onDone);
  await jest.advanceTimersByTimeAsync(0);
  return { onDone, cancel };
}

beforeEach(() => {
  jest.useFakeTimers();
  stop.mockClear();
  jest.mocked(listenToOlderDoses).mockReset().mockReturnValue(stop);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

it('entrega uma vez, quando o servidor respondeu a todas, e para de escutar', async () => {
  const { onDone } = await read();
  expect(jest.mocked(listenToOlderDoses).mock.calls.map(([uid, scope]) => [uid, scope])).toEqual(PARTS.map((part) => ['pessoa', part]));
  answer(1, device(doses()));
  answer(1, doses());
  answer(0, device(doses()));
  expect(onDone).not.toHaveBeenCalled();
  answer(0, doses());
  expect(onDone.mock.calls).toEqual([[[{ list: doses(), hasFailed: false }, { list: doses(), hasFailed: false }]]]);
  expect(stop).toHaveBeenCalledTimes(2);
  answer(0, device(doses()));
  await jest.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS);
  expect(onDone).toHaveBeenCalledTimes(1);
});

it('servidor calado: entrega o que o aparelho tem; cada resposta renova a espera', async () => {
  const { onDone } = await read();
  await jest.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS - 1);
  answer(1, doses());
  answer(0, device(doses()));
  await jest.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS - 1);
  expect(onDone).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(onDone.mock.calls).toEqual([[[{ list: device(doses()), hasFailed: false }, { list: doses(), hasFailed: false }]]]);
});

it('leitura recusada não espera: vale o que já tinha chegado', async () => {
  const { onDone } = await read();
  answer(0, doses());
  answer(1, device(doses()));
  refuse(1);
  expect(onDone.mock.calls).toEqual([[[{ list: doses(), hasFailed: false }, { list: device(doses()), hasFailed: true }]]]);
});

it('ao desistir, para de escutar e não entrega nada', async () => {
  const { onDone, cancel } = await read();
  cancel();
  expect(stop).toHaveBeenCalledTimes(2);
  answer(0, doses());
  answer(1, doses());
  await jest.advanceTimersByTimeAsync(SERVER_TIMEOUT_MS);
  expect(onDone).not.toHaveBeenCalled();
});
