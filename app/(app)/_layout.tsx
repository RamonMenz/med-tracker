import { Stack } from 'expo-router';

import { usePalette } from '@/theme/useColorScheme';

/** Só com conta, autorização e apresentação vista: quem confere é o app/_layout.tsx. */
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: usePalette().bg } }} />;
}
