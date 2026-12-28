// Fonte única dos caminhos do Firestore. Nenhum outro arquivo monta caminho com texto.

export const userDocPath = (uid: string) => `users/${uid}`;
export const accountDeletionDocPath = (uid: string) => `accountDeletions/${uid}`;

export const medicationsCollectionPath = (uid: string) => `${userDocPath(uid)}/medications`;
export const medicationDocPath = (uid: string, medicationId: string) =>
  `${medicationsCollectionPath(uid)}/${medicationId}`;

export const schedulesCollectionPath = (uid: string) => `${userDocPath(uid)}/schedules`;
export const scheduleDocPath = (uid: string, scheduleId: string) => `${schedulesCollectionPath(uid)}/${scheduleId}`;

export const dosesCollectionPath = (uid: string) => `${userDocPath(uid)}/doses`;
export const doseDocPath = (uid: string, doseId: string) => `${dosesCollectionPath(uid)}/${doseId}`;
