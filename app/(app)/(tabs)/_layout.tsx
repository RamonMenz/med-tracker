import { Tabs } from 'expo-router';
import { Platform, type ViewStyle } from 'react-native';

import { TabBar } from '@/components/ui/TabBar';
import { usePalette } from '@/theme/useColorScheme';

/**
 * Na Web, a aba inativa só fica atrás da ativa, e o Tab do teclado passaria pelos botões dela, invisíveis.
 * `visibility` os tira do foco sem perder a posição da rolagem. A propriedade é só do CSS e não está em ViewStyle.
 */
const HIDDEN_ON_WEB = Platform.OS === 'web' ? ({ visibility: 'hidden' } as ViewStyle) : undefined;

/** As telas que se abrem a partir destas ficam fora daqui, por cima da barra. */
export default function TabsLayout() {
  const { bg } = usePalette();

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={({ navigation }) => ({
        headerShown: false,
        sceneStyle: [{ backgroundColor: bg }, navigation.isFocused() ? undefined : HIDDEN_ON_WEB],
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Hoje' }} />
      <Tabs.Screen name="medications" options={{ title: 'Remédios' }} />
      <Tabs.Screen name="history" options={{ title: 'Histórico' }} />
      <Tabs.Screen name="settings" options={{ title: 'Ajustes' }} />
    </Tabs>
  );
}
