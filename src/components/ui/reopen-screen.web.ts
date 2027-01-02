/** Na Web, recarrega em vez de remontar: também refaz o que falhou fora da tela, como a abertura do banco. */
export const reopenScreen: (remount: () => Promise<void>) => void = () => window.location.reload();
