import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { auth } from '@/services/firebase';

interface Session {
  user: User | null;
  /** Até o aparelho dizer se há uma conta guardada. */
  isLoading: boolean;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const session = useMemo(() => ({ user: user ?? null, isLoading: user === undefined }), [user]);
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (session === null) throw new Error('useSession precisa do SessionProvider.');
  return session;
}
