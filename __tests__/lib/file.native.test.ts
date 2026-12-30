import { shareAsync } from 'expo-sharing';

const { clearSavedCsv, KEEP_FOR_MS, saveCsv } = jest.requireActual<typeof import('@/lib/file.native')>('@/lib/file.native');

/** O disco de mentira: caminho → conteúdo. */
const mockDisk = new Map<string, string>();
let logged: jest.SpyInstance;

jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) => parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) { this.uri = join(parts); }
    get exists() { return [...mockDisk.keys()].some((path) => path === this.uri || path.startsWith(`${this.uri}/`)); }
    create() { mockDisk.set(this.uri, 'pasta'); }
    delete() {
      if (!this.exists) throw new Error('não existe');
      for (const path of [...mockDisk.keys()]) if (path === this.uri || path.startsWith(`${this.uri}/`)) mockDisk.delete(path);
    }
  }
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) { this.uri = join(parts); }
    write(content: string) { mockDisk.set(this.uri, content); }
  }
  return { Directory, File, Paths: { cache: { uri: 'file:///cache' } } };
});

const files = () => [...mockDisk].filter(([, content]) => content !== 'pasta');

beforeEach(() => {
  jest.useFakeTimers({ now: 1000 });
  mockDisk.clear();
  jest.mocked(shareAsync).mockReset().mockResolvedValue(undefined);
  logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

it('grava no cache, compartilha e apaga depois do tempo de o outro app ler', async () => {
  await saveCsv('doses.csv', 'conteúdo');
  const [[uri, content] = []] = files();
  expect(uri).toMatch(/^file:\/\/\/cache\/.+\/doses\.csv$/);
  expect(content).toBe('conteúdo');
  expect(shareAsync).toHaveBeenCalledWith(uri, { mimeType: 'text/csv' });
  jest.advanceTimersByTime(KEEP_FOR_MS - 1);
  expect(files()).toHaveLength(1);
  jest.advanceTimersByTime(1);
  expect(mockDisk.size).toBe(0);
});

it('apagar uma exportação não alcança a seguinte', async () => {
  await saveCsv('doses.csv', 'primeira');
  jest.advanceTimersByTime(KEEP_FOR_MS - 1);
  await saveCsv('doses.csv', 'segunda');
  jest.advanceTimersByTime(1);
  expect(files().map(([, content]) => content)).toEqual(['segunda']);
});

it('se não der para compartilhar, apaga na hora e avisa quem pediu', async () => {
  jest.mocked(shareAsync).mockRejectedValue(new Error('caminho-do-arquivo'));
  await expect(saveCsv('doses.csv', 'conteúdo')).rejects.toThrow();
  expect(mockDisk.size).toBe(0);
});

it('apaga o que sobrou, e não falha quando não há nada', async () => {
  await saveCsv('doses.csv', 'conteúdo');
  await clearSavedCsv();
  expect(mockDisk.size).toBe(0);
  await clearSavedCsv();
  // A hora de apagar chega depois: já não há o que apagar.
  jest.advanceTimersByTime(KEEP_FOR_MS);
  expect(logged).not.toHaveBeenCalled();
});
