import { readFileSync } from 'node:fs';

import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { setLogLevel } from 'firebase/firestore';

/** Projeto fictício: o prefixo `demo-` impede qualquer acesso a um projeto real. */
export function startEnvironment(): Promise<RulesTestEnvironment> {
  // Cada recusa esperada viraria um aviso no terminal.
  setLogLevel('silent');
  return initializeTestEnvironment({
    projectId: 'demo-med-tracker',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
}

/** Banco visto por quem entrou na conta. */
export const signedInAs = (environment: RulesTestEnvironment, uid: string, provider: 'google.com' | 'password' = 'google.com') =>
  environment.authenticatedContext(uid, { firebase: { sign_in_provider: provider, identities: {} } }).firestore();

const RUN = Date.now().toString(36);
let accounts = 0;
/** Conta nova a cada chamada e a cada rodada: nada do que outro teste gravou aparece nela. */
export function newUid(): string {
  accounts += 1;
  return `pessoa-${RUN}-${process.pid}-${accounts}`;
}
