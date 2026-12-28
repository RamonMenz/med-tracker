import { type Auth, connectAuthEmulator } from 'firebase/auth';

export function connectToEmulators(auth: Auth, host: string): void {
  if (!auth.app.options.projectId?.startsWith('demo-')) throw new Error('O teste só roda com um projeto demo-*.');
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
}
