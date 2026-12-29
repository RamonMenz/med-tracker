export interface Disk {
  items: Map<string, string>;
  /** O que o armazenamento faz no lugar de responder. */
  problem: 'fails' | 'hangs' | null;
}

export const newDisk = (): Disk => ({ items: new Map(), problem: null });

// Fica em `globalThis`: recarregar os módulos, que faz o papel de fechar o app, não apaga o disco.
const shared = globalThis as { mockDisk?: Disk };
export const disk: Disk = (shared.mockDisk ??= newDisk());

/** O mesmo que src/features/offline usa do AsyncStorage. */
export function storageOf(target: Disk) {
  async function access<Result>(operation: () => Result): Promise<Result> {
    if (target.problem === 'fails') throw new Error('Remédio secreto');
    if (target.problem === 'hangs') return new Promise(() => undefined);
    // Cada acesso leva um tempo: outra ação pode acontecer no meio.
    await new Promise((resolve) => setImmediate(resolve));
    return operation();
  }
  return {
    getItem: (key: string) => access(() => target.items.get(key) ?? null),
    setItem: (key: string, value: string) => access(() => void target.items.set(key, value)),
    removeItem: (key: string) => access(() => void target.items.delete(key)),
    getAllKeys: () => access(() => [...target.items.keys()]),
    multiGet: (keys: string[]) => access(() => keys.map((key) => [key, target.items.get(key) ?? null])),
    multiRemove: (keys: string[]) => access(() => keys.forEach((key) => target.items.delete(key))),
  };
}

export const deviceStorage = storageOf(disk);
