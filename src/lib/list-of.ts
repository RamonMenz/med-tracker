/** "remédios, horários e doses". O motor do app no Android não tem `Intl.ListFormat`. */
export const listOf = (items: readonly string[]): string => items.join(', ').replace(/, ([^,]*)$/, ' e $1');
