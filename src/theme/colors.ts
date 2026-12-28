/**
 * Paleta calma, com o azul como cor principal. Vermelho (`danger`) só para apagar: erro de campo e
 * avisos usam `notice`, porque o app não alarma (spec §4, SEG-05).
 *
 * Todo par usado na tela é conferido em `__tests__/theme/contrast.test.ts`.
 */
export const colors = {
  light: {
    primary: '#2563EB',
    primaryFg: '#FFFFFF',
    /** Fundo de realce: ícone de seção, opção escolhida. */
    primaryTint: '#EFF6FF',
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    /** Só decoração. O que se toca usa `controlBorder`. */
    border: '#E2E8F0',
    controlBorder: '#7D8BA0',
    text: '#1E293B',
    muted: '#5F6F86',
    notice: '#B45309',
    success: '#047857',
    danger: '#BE123C',
    dangerFg: '#FFFFFF',
    // Par próprio, em vez de clarear o botão: o rótulo continua legível.
    disabledBg: '#E2E8F0',
    disabledFg: '#475569',
    switchThumb: '#FFFFFF',
    switchTrackOn: '#2563EB',
  },
  dark: {
    primary: '#60A5FA',
    primaryFg: '#0B1220',
    primaryTint: '#152238',
    bg: '#0B1220',
    surface: '#172033',
    border: '#2A3852',
    controlBorder: '#64748B',
    text: '#E2E8F0',
    muted: '#94A3B8',
    notice: '#FBBF24',
    success: '#34D399',
    danger: '#FB7185',
    dangerFg: '#0B1220',
    disabledBg: '#2A3852',
    disabledFg: '#94A3B8',
    switchThumb: '#E2E8F0',
    switchTrackOn: '#2563EB',
  },
} as const;

export type ColorScheme = keyof typeof colors;
