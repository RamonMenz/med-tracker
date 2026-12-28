import AsyncStorage from '@react-native-async-storage/async-storage';

/** Área privada do app, sem criptografia própria e fora das cópias do Android (tools/with-private-data.js). */
export const deviceStorage: typeof AsyncStorage | null = AsyncStorage;
