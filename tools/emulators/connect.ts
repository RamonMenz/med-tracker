import { type Auth, connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, type Firestore } from 'firebase/firestore';

export function connectToEmulators(auth: Auth, firestore: Firestore, host: string): void {
  if (!auth.app.options.projectId?.startsWith('demo-')) throw new Error('O teste só roda com um projeto demo-*.');
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(firestore, host, 8080);
}
