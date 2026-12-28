import { type Auth, connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, doc, type Firestore, serverTimestamp, setDoc } from 'firebase/firestore';

import { medicationDocPath } from '../../src/lib/firestore-paths';

/** Liga o login ao emulador e devolve o `openFirestore` que faz o mesmo com o banco. */
export function connectToEmulators(auth: Auth, openFirestore: () => Firestore, host: string): () => Firestore {
  if (!auth.app.options.projectId?.startsWith('demo-')) throw new Error('O teste só roda com um projeto demo-*.');
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });

  return () => {
    const firestore = openFirestore();
    connectFirestoreEmulator(firestore, host, 8080);
    // Ainda não há tela de cadastro (T-402): na Web, o teste grava um remédio por aqui.
    Object.assign(globalThis, {
      saveTestMedication: (name: string) => {
        const now = serverTimestamp();
        const medication = { name, note: null, status: 'active', createdAt: now, updatedAt: now };
        void setDoc(doc(firestore, medicationDocPath(auth.currentUser?.uid ?? '', String(Date.now()))), medication);
      },
    });
    return firestore;
  };
}
