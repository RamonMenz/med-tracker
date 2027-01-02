/** No Android, monta a tela de novo. O par `.web.ts` recarrega a página. */
export function reopenScreen(remount: () => Promise<void>): void {
  void remount();
}
