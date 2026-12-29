import { type Auth, connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { connectFirestoreEmulator as connectLiteEmulator, getFirestore as getLite } from 'firebase/firestore/lite';

/** Liga o login ao emulador e devolve o `openFirestore` que faz o mesmo com o banco. */
export function connectToEmulators(auth: Auth, openFirestore: () => Firestore, host: string): () => Firestore {
  if (!auth.app.options.projectId?.startsWith('demo-')) throw new Error('O teste só roda com um projeto demo-*.');
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  // A exclusão da conta usa esta instância (src/features/account-deletion/account-deletion.repo.ts).
  connectLiteEmulator(getLite(auth.app), host, 8080);

  return () => {
    const firestore = openFirestore();
    connectFirestoreEmulator(firestore, host, 8080);
    return firestore;
  };
}
