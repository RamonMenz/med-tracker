import { View, type ViewProps } from 'react-native';

import { usePalette } from '@/theme/useColorScheme';

import { CheckIcon, NoticeIcon } from './icons';
import { Text } from './Text';

export interface FeedbackProps extends Omit<ViewProps, 'children'> {
  tone: 'notice' | 'success';
  message: string;
}

/** Resultado de uma ação, perto dela e lido em voz alta. O ícone acompanha a cor. */
export function Feedback({ tone, message, className = '', ...props }: FeedbackProps) {
  const color = usePalette()[tone];
  const Icon = tone === 'success' ? CheckIcon : NoticeIcon;

  return (
    <View className={`flex-row items-start gap-2 ${className}`} {...props}>
      <View className="h-6 justify-center">
        <Icon size={18} color={color} aria-hidden />
      </View>
      <Text accessibilityRole="alert" color={color} className="flex-1">
        {message}
      </Text>
    </View>
  );
}
