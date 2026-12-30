/** O navegador pode baixar sem mostrar nada. */
export const SAVED_MESSAGE: string | null = 'Arquivo enviado para os downloads do navegador.';

export async function saveCsv(name: string, csv: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** O arquivo vai direto para os downloads: o app não guarda cópia. */
export async function clearSavedCsv(): Promise<void> {}
