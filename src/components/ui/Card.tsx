import { View, type ViewProps } from 'react-native';

export function Card({ className = '', ...props }: ViewProps) {
  return (
    <View
      className={`gap-3 rounded-2xl border border-light-border bg-light-surface p-4 dark:border-dark-border dark:bg-dark-surface ${className}`}
      {...props}
    />
  );
}
