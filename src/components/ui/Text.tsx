import { Platform, Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { headingLevel } from './web-semantics';

export type TextVariant = 'title' | 'section' | 'body' | 'label' | 'caption';

/** Nada abaixo de 16 px: o público inclui pessoas idosas. */
const VARIANT_CLASSNAME: Record<TextVariant, string> = {
  title: 'text-[28px] font-bold text-light-text dark:text-dark-text',
  section: 'text-[20px] font-semibold text-light-text dark:text-dark-text',
  body: 'text-[16px] leading-[24px] text-light-text dark:text-dark-text',
  label: 'text-[16px] font-semibold text-light-text dark:text-dark-text',
  caption: 'text-[16px] text-light-muted dark:text-dark-muted',
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: string;
}

export function Text({
  variant = 'body',
  color,
  className = '',
  style,
  accessibilityRole = variant === 'title' || variant === 'section' ? 'header' : undefined,
  // No navegador, o papel "alert" já faz o leitor falar. No Android ele é só um rótulo.
  accessibilityLiveRegion = accessibilityRole === 'alert' && Platform.OS === 'android' ? 'polite' : undefined,
  ...props
}: TextProps) {
  return (
    <RNText
      className={`${VARIANT_CLASSNAME[variant]} ${className}`}
      style={[color === undefined ? null : { color }, style]}
      accessibilityRole={accessibilityRole}
      accessibilityLiveRegion={accessibilityLiveRegion}
      {...(accessibilityRole === 'header' ? headingLevel(variant === 'title' ? 1 : 2) : undefined)}
      {...props}
    />
  );
}
