import { freeText, toCsv } from '@/lib/csv';

it('abre no Excel em português: marca dos acentos, separador dito e linhas do Windows', () => {
  expect(toCsv([['data', 'remedio'], ['28/12/2026', 'Remédio A']])).toBe('\uFEFFsep=;\r\ndata;remedio\r\n28/12/2026;Remédio A\r\n');
});

it('separador, aspas e quebra de linha dentro de um texto não mudam as colunas', () => {
  expect(toCsv([['com ; e "aspas"', 'duas\nlinhas', 'simples']])).toBe('\uFEFFsep=;\r\n"com ; e ""aspas""";"duas\nlinhas";simples\r\n');
});

it.each(['=1+1', '+5', '-com água', '@nome', '\tespaço', '1/2', '1-2', '1.5', '08:00', '1 1/2', ' 1/2'])('a planilha não interpreta "%s"', (text) => {
  expect(freeText(text)).toBe(`'${text}`);
});

it.each(['Remédio A', '1 comprimido', '1/2 comprimido', '5', '0,5', '0,5 mg/mL', ''])('"%s" fica como está', (text) => {
  expect(freeText(text)).toBe(text);
});
