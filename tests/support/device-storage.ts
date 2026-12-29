interface Disk {
  items: Map<string, string>;
  /** O que o armazenamento faz no lugar de responder. */
  problem: 'fails' | 'hangs' | null;
}

// Fica em `globalThis`: recarregar os módulos, que faz o papel de fechar o app, não apaga o disco.
const shared = globalThis as { mockDisk?: Disk };
export const disk: Disk = (shared.mockDisk ??= { items: new Map(), problem: null });

async function access<Result>(operation: () => Result): Promise<Result> {
  if (disk.problem === 'fails') throw new Error('Remédio secreto');
  if (disk.problem === 'hangs') return new Promise(() => undefined);
  // Cada acesso leva um tempo: outra ação pode acontecer no meio.
  await new Promise((resolve) => setImmediate(resolve));
  return operation();
}

/** O mesmo que src/features/offline usa do AsyncStorage. */
export const deviceStorage = {
  getItem: (key: string) => access(() => disk.items.get(key) ?? null),
  setItem: (key: string, value: string) => access(() => void disk.items.set(key, value)),
  removeItem: (key: string) => access(() => void disk.items.delete(key)),
  getAllKeys: () => access(() => [...disk.items.keys()]),
  multiGet: (keys: string[]) => access(() => keys.map((key) => [key, disk.items.get(key) ?? null])),
  multiRemove: (keys: string[]) => access(() => keys.forEach((key) => disk.items.delete(key))),
};
