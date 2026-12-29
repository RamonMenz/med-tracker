import { errorCode } from './logger';

// O Firestore Lite usa `unknown` quando o pedido não chega ao servidor.
const NO_RESPONSE_CODES = ['timeout', 'unavailable', 'unknown', 'deadline-exceeded', 'auth/network-request-failed'];

/** O pedido não teve resposta. Ele pode ter chegado ao servidor. */
export const isNoResponse = (error: unknown): boolean => NO_RESPONSE_CODES.includes(errorCode(error) ?? '');
