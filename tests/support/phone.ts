import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, disableNetwork, enableNetwork, type Firestore, getFirestore, terminate } from 'firebase/firestore';

import type { DosesList } from '@/features/doses/doses.repo';
import type { MedicationsList } from '@/features/medications/medications.repo';
import type { Refusal } from '@/features/offline/unsent-writes';

import { type Disk, disk as sharedDisk, storageOf } from './device-storage';

/**
 * Um celular com o SDK de verdade. No Android, a fila e a memória do Firestore somem quando o app fecha: cada
 * abertura é uma instância nova do banco, com o mesmo disco. Dois celulares ao mesmo tempo precisam de discos diferentes.
 */

interface App {
  doses: typeof import('@/features/doses/doses.repo');
  medications: typeof import('@/features/medications/medications.repo');
  unsentWrites: typeof import('@/features/offline/unsent-writes');
  accountData: typeof import('@/features/offline/account-data.storage');
  unsentRepo: typeof import('@/features/auth/unsent.repo');
}

let instances = 0;

export class Phone {
  app!: App;
  firestore!: Firestore;
  /** A última lista que a tela mostraria. */
  list: MedicationsList | null = null;
  doses: DosesList | null = null;
  /** Chamado a cada lista de doses que a tela receberia. */
  onDoses: () => void = () => undefined;
  refusals: Refusal[] = [];
  isOnline = false;
  private wasOnline = false;
  private stop: () => void = () => undefined;

  constructor(
    readonly uid: string,
    /** `null`: um navegador, em que o app não guarda a fila. */
    readonly disk: Disk | null = sharedDisk,
  ) {}

  /** Fecha o app, se estava aberto, e abre de novo. */
  async open({ online }: { online: boolean }): Promise<void> {
    await this.close();
    jest.isolateModules(() => {
      jest.doMock('@/services/firebase', () => ({ currentFirestore: () => this.firestore }));
      jest.doMock('./device-storage', () => ({ deviceStorage: this.disk && storageOf(this.disk) }));
      this.app = {
        doses: jest.requireActual('@/features/doses/doses.repo'),
        medications: jest.requireActual('@/features/medications/medications.repo'),
        unsentWrites: jest.requireActual('@/features/offline/unsent-writes'),
        accountData: jest.requireActual('@/features/offline/account-data.storage'),
        unsentRepo: jest.requireActual('@/features/auth/unsent.repo'),
      };
    });
    this.app.unsentWrites.watchRefusals((refusal) => this.refusals.push(refusal));
    await this.enter({ online });
  }

  /** Entra na conta, com outra instância do banco, como faz o `ConsentProvider`. */
  async enter({ online }: { online: boolean }): Promise<void> {
    await this.leave();
    instances += 1;
    this.firestore = getFirestore(initializeApp({ projectId: 'demo-med-tracker' }, `celular-${instances}`));
    connectFirestoreEmulator(this.firestore, '127.0.0.1', 8080, {
      mockUserToken: { sub: this.uid, firebase: { sign_in_provider: 'google.com', identities: {} } },
    });
    this.wasOnline = online;
    this.isOnline = online;
    if (!online) await disableNetwork(this.firestore);
  }

  /**
   * A rede volta ou cai. Depois de cair, só volta com outra instância: desligar e religar a mesma no meio de um envio,
   * o que o app nunca faz, derruba o próprio SDK ("INTERNAL ASSERTION FAILED").
   */
  async flipNetwork(): Promise<void> {
    this.isOnline = !this.wasOnline;
    if (this.wasOnline) return disableNetwork(this.firestore);
    this.wasOnline = true;
    return enableNetwork(this.firestore);
  }

  /** O que o `MedicationsProvider` e o `DosesProvider` fazem. */
  async show(fromDay = '2026-12-26'): Promise<void> {
    await this.app.unsentWrites.resumeUnsentWrites(this.uid);
    const fail = (error: unknown) => { throw error; };
    const stops = [
      this.app.medications.listenToMedications(this.uid, (list) => { this.list = list; }, fail),
      this.app.doses.listenToDoses(this.uid, fromDay, (list) => { this.doses = list; this.onDoses(); }, fail),
    ];
    this.stop = () => stops.forEach((stop) => stop());
  }

  async leave(): Promise<void> {
    this.stop();
    this.stop = () => undefined;
    this.list = null;
    this.doses = null;
    if (this.firestore) await terminate(this.firestore);
  }

  async close(): Promise<void> {
    await this.leave();
    // Um app fechado não grava mais nada: o que ele estava gravando termina antes da próxima abertura.
    await new Promise((resolve) => setTimeout(resolve, 5));
  }

  /** Nome de cada remédio na tela, com `*` no que ainda não subiu. */
  names = () => this.list?.medications.map(({ name, isPending }) => name + (isPending ? '*' : '')).sort() ?? null;
}

export async function waitFor(check: () => unknown, description: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`tempo esgotado: ${description}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
