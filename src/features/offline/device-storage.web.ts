import type AsyncStorage from '@react-native-async-storage/async-storage';

/** Na Web, o próprio Firestore guarda tudo no navegador: outra cópia só aumentaria a exposição. */
export const deviceStorage: typeof AsyncStorage | null = null;
