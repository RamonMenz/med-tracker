const SEPARATOR = ';';
const LINE_BREAK = '\r\n';
/** Sem esta marca, o Excel troca os acentos. */
const BOM = '\uFEFF';
/** Com a marca acima, o Excel espera vírgula e põe a linha inteira numa coluna só. Esta primeira linha diz qual é o separador. */
const SEPARATOR_LINE = `sep=${SEPARATOR}`;

/** `=1+1` viraria conta, e `- com água`, erro. */
const LOOKS_LIKE_FORMULA = /^[=+\-@\t\r]/;
/** "1/2" viraria 1º de fevereiro. */
const LOOKS_LIKE_DATE = /^\s*\d[\d\s]*[/.:-][\d\s/.:,-]*$/;

/** Texto escrito pela pessoa. O apóstrofo faz a planilha mostrar o que está escrito, sem interpretar. */
export const freeText = (text: string): string => (LOOKS_LIKE_FORMULA.test(text) || LOOKS_LIKE_DATE.test(text) ? `'${text}` : text);

const cell = (value: string): string => (/[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

/** Tabela que abre no Excel em português. Adaptado de `src/lib/csv.ts` do Aferi. */
export const toCsv = (rows: string[][]): string =>
  BOM + [SEPARATOR_LINE, ...rows.map((row) => row.map(cell).join(SEPARATOR))].join(LINE_BREAK) + LINE_BREAK;
