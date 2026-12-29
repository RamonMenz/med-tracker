import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { tokens } from '@/theme/tokens';
import { usePalette } from '@/theme/useColorScheme';

import { DoseIcon, HistoryIcon, type LucideIcon, MedicationIcon, SettingsIcon } from './icons';
import { Text } from './Text';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, LucideIcon> = { index: DoseIcon, medications: MedicationIcon, history: HistoryIcon, settings: SettingsIcon };

/**
 * Rótulos de 16 px, que crescem com a letra do celular: quando não cabem numa linha, as abas passam para outra. A
 * barra pronta do React Navigation tem altura fixa e cortaria o texto.
 */
export function TabBar({ state, descriptors, navigation }: TabBarProps) {
  const palette = usePalette();

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="border-t border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
      <View className="flex-row flex-wrap px-1" style={tokens.page} accessibilityRole="tablist">
        {state.routes.map(({ key, name, params }, index) => {
          const isSelected = state.index === index;
          const Icon = ICONS[name];
          const color = isSelected ? palette.primary : palette.text;

          function handlePress() {
            const { defaultPrevented } = navigation.emit({ type: 'tabPress', target: key, canPreventDefault: true });
            if (!isSelected && !defaultPrevented) navigation.navigate(name, params);
          }

          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              aria-selected={isSelected}
              onPress={handlePress}
              // A aba aberta tem também um traço em cima: a cor não é a única diferença.
              className={`min-h-[56px] min-w-[48px] grow items-center justify-center border-t-2 px-1 py-1 ${
                isSelected ? 'border-light-primary dark:border-dark-primary' : 'border-transparent'
              }`}
            >
              {Icon ? <Icon size={22} color={color} aria-hidden /> : null}
              <Text color={color} className="text-center">
                {descriptors[key]?.options.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
