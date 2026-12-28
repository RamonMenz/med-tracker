/** Na ordem em que são apagados do servidor. */
export const DELETION_STEPS = ['doses', 'horários', 'remédios', 'perfil'] as const;
export type DeletionStep = (typeof DELETION_STEPS)[number];
