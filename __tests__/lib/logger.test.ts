import { logError } from '@/lib/logger';

const MESSAGE = 'Remédio A de pessoa@example.com';

afterEach(() => jest.restoreAllMocks());

test.each([
  ['o código', Object.assign(new Error(MESSAGE), { code: 'permission-denied' }), '[doses.save] permission-denied'],
  ['o tipo', new TypeError(MESSAGE), '[doses.save] TypeError'],
  ['nada além do lugar', MESSAGE, '[doses.save] erro desconhecido'],
])('registra o lugar e %s, nunca a mensagem', (_, error, expected) => {
  const output = jest.spyOn(console, 'error').mockImplementation(() => undefined);

  logError('doses.save', error);

  expect(output.mock.calls).toEqual([[expected]]);
});
