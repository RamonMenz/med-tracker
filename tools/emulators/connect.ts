import { type Auth, connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { connectFirestoreEmulator as connectLiteEmulator, getFirestore as getLite } from 'firebase/firestore/lite';

import { addMedication } from '../../src/features/medications/medications.repo';
import type { ScheduleInput } from '../../src/types/models';

const TEST_SCHEDULE: Omit<ScheduleInput, 'medicationId'> = {
  kind: 'fixed',
  doseLabel: '1 comprimido',
  times: ['08:00'],
  weekdays: null,
  intervalHours: null,
  effectiveFrom: '2026-12-28T00:00',
  endDate: null,
};

/** Liga o login ao emulador e devolve o `openFirestore` que faz o mesmo com o banco. */
export function connectToEmulators(auth: Auth, openFirestore: () => Firestore, host: string): () => Firestore {
  if (!auth.app.options.projectId?.startsWith('demo-')) throw new Error('O teste só roda com um projeto demo-*.');
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  // A exclusão da conta usa esta instância (src/features/account-deletion/account-deletion.repo.ts).
  connectLiteEmulator(getLite(auth.app), host, 8080);

  return () => {
    const firestore = openFirestore();
    connectFirestoreEmulator(firestore, host, 8080);
    // Ainda não há tela de cadastro (T-402): na Web, o teste cadastra por aqui.
    Object.assign(globalThis, {
      saveTestMedication: (name: string) =>
        addMedication(auth.currentUser?.uid ?? '', { name, note: null }, TEST_SCHEDULE),
    });
    return firestore;
  };
}
