import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Feedback } from './Feedback';
import { Text } from './Text';

export interface OptionGroupProps {
  label: string;
  /** `radiogroup`: escolhe uma. `group`: várias. */
  role: 'radiogroup' | 'group';
  error?: string;
  /** Lado a lado, quebrando a linha. */
  isInline?: boolean;
  children: ReactNode;
}

export function OptionGroup({ label, role, error, isInline = false, children }: OptionGroupProps) {
  return (
    <View role={role} aria-label={label} className="gap-1.5">
      <Text variant="label">{label}</Text>
      <View className={`gap-2 ${isInline ? 'flex-row flex-wrap' : ''}`}>{children}</View>
      {error === undefined ? null : <Feedback tone="notice" message={error} />}
    </View>
  );
}
