import { withTimeout } from '@/lib/with-timeout';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('devolve a resposta ou a falha da operação e não deixa contagem pendente', async () => {
  await expect(withTimeout(Promise.resolve('ok'), 1000)).resolves.toBe('ok');
  await expect(withTimeout(Promise.reject(new Error('falha')), 1000)).rejects.toThrow('falha');
  expect(jest.getTimerCount()).toBe(0);
});

test('sem resposta no prazo, falha com o código timeout', async () => {
  const result = expect(withTimeout(new Promise(() => undefined), 1000)).rejects.toMatchObject({ code: 'timeout' });
  jest.advanceTimersByTime(1000);
  await result;
});
