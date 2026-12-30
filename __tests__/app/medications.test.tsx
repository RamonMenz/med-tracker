import type DateTimePicker from '@react-native-community/datetimepicker';
import { act, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, screen, within } from 'expo-router/testing-library';
import type { ComponentProps } from 'react';

import { applyWindowTheme } from '@/components/ui/window-theme';
import { recordOf } from '@/domain/dose-record';
import { expectedDoses } from '@/domain/schedule';
import { stopVersion } from '@/domain/schedule-change';
import { listenToDoses } from '@/features/doses/doses.repo';
import { canMarkForDeletion, countDoses, eraseMarkedMedication, markForDeletion } from '@/features/medications/medication-deletion.repo';
import { addMedication, changeMedication, listenToMedications, type MedicationsList } from '@/features/medications/medications.repo';
import { type Refusal, watchRefusals } from '@/features/offline/unsent-writes';
import type { ExpectedDose, Medication, Schedule } from '@/types/models';

import { auditAccessibility } from '../../test-utils/audit-accessibility';
import { stopped, version } from '../../test-utils/schedules';
import { announceUser, prepareDeviceOf } from '../../test-utils/session';

jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn(() => () => undefined) }));

type PickerProps = ComponentProps<typeof DateTimePicker>;
/** O relógio ou o calendário aberto, no lugar da janela do Android. */
let mockPicker: PickerProps | null = null;
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: (props: PickerProps) => {
    mockPicker = props;
    return null;
  },
}));

const add = jest.mocked(addMedication);
const save = jest.mocked(changeMedication);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tab = (name: string) => screen.getByRole('tab', { name });
const radio = (name: string) => screen.getByRole('radio', { name });
const field = (label: string) => screen.getByLabelText(label);
const NOW = new Date(2026, 11, 28, 10, 0);

const medication = (id: string, name: string, change: Partial<Medication> = {}): MedicationsList['medications'][number] => ({
  id, name, note: null, status: 'active', createdAt: NOW, updatedAt: NOW, isPending: false, ...change,
});
const listed = (schedule: Schedule, isPending = false) => ({ ...schedule, isPending });
const LIST: MedicationsList = { medications: [], schedules: [], isConfirmed: true, unreadableCount: 0, isPartial: false };

beforeEach(async () => {
  jest.clearAllMocks();
  // Só a data: os temporizadores continuam de verdade.
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'],
  });
  mockPicker = null;
  add.mockReset().mockResolvedValue('novo');
  save.mockReset().mockResolvedValue(undefined);
  await prepareDeviceOf('pessoa');
});
afterEach(() => jest.useRealTimers());

async function open(url: string, list: MedicationsList | null = LIST) {
  const result = await renderRouter('./app', { initialUrl: url });
  await announceUser('pessoa');
  if (list) await answer(list);
  return result;
}
const answer = (list: MedicationsList) => act(async () => jest.mocked(listenToMedications).mock.calls.at(-1)?.[1](list));

/** Escolhe na janela do Android. */
async function choose(name: string, ...date: [number, number, number?]) {
  await userEvent.press(button(name));
  const [first, second, third] = date;
  const chosen = third === undefined ? new Date(2026, 0, 15, first, second) : new Date(first, second - 1, third, 12);
  const props = mockPicker;
  await act(async () => props?.onValueChange?.({ nativeEvent: { timestamp: 0, utcOffset: 0 } }, chosen));
}

describe('lista', () => {
  it('separa por situação, em ordem de nome, e diz tudo em texto', async () => {
    const result = await open('/medications', {
      ...LIST,
      medications: [
        medication('4', 'Terminado'), medication('2', 'Zinco'), medication('1', 'Água', { note: 'com comida' }),
        medication('3', 'Futuro'), medication('5', 'Parado'), medication('6', 'Sem dados'), medication('7', 'Sumindo', { status: 'deleting' }),
      ],
      schedules: [
        listed(version({ medicationId: '1', times: ['08:00', '20:00'], endDate: '2027-01-10' })),
        listed(version({ medicationId: '2', kind: 'asNeeded', times: [] }), true),
        listed(version({ medicationId: '3', effectiveFrom: '2027-01-02T00:00' })),
        listed(version({ medicationId: '4', endDate: '2026-12-27' })),
        listed(stopped('2026-12-20T00:00', '5')),
      ],
    });
    const headers = screen.getAllByRole('header').map((header) => header.props.children);
    expect(headers).toEqual([
      'Remédios', 'Em uso', 'Água', 'Zinco', 'Começam depois', 'Futuro', 'Encerrados', 'Parado', 'Terminado', 'Sem agenda', 'Sem dados',
    ]);
    for (const text of [
      'Todos os dias: 08:00 e 20:00', 'Em uso até 10/01/2027', 'Observação: com comida', 'Pendente de sincronização',
      'Começa em 02/01/2027', 'Uso encerrado', 'Terminou em 27/12/2026', 'Não foi possível ler a agenda deste remédio.',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(auditAccessibility(result)).toEqual([]);
  });

  it('só diz que não há remédios quando o servidor confirmou', async () => {
    await open('/medications', null);
    expect(screen.getByText('Carregando…')).toBeOnTheScreen();
    const none = () => screen.queryByText('Nenhum remédio cadastrado.');

    await answer({ ...LIST, isConfirmed: false });
    expect(none()).toBeNull();
    expect(screen.getByText(/^O servidor ainda não respondeu\. Se você já cadastrou/)).toBeOnTheScreen();
    await answer({ ...LIST, unreadableCount: 1 });
    expect(none()).toBeNull();
    expect(screen.getByText(/pode estar incompleta/)).toBeOnTheScreen();
    await answer(LIST);
    expect(none()).toBeOnTheScreen();
  });

  it('a leitura recusada não apaga o que já estava na tela', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await open('/medications', { ...LIST, medications: [medication('1', 'Remédio A')], schedules: [listed(version({ medicationId: '1' }))] });
    await act(async () => jest.mocked(listenToMedications).mock.calls.at(-1)?.[2](new Error('texto interno')));
    expect(screen.getByText(/^Não foi possível ler seus remédios\./)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Remédio A' })).toBeOnTheScreen();
    expect(screen.queryByText(/texto interno/)).toBeNull();
  });

  it('gravações recusadas: avisa cada uma, sem repetir, até a pessoa fechar', async () => {
    const result = await open('/');
    const refusals: Refusal[] = [{ reason: 'medicationGone', dose: null }, { reason: 'medicationGone', dose: null }, { reason: 'kept', dose: null }];
    await act(async () => refusals.forEach((refusal) => jest.mocked(watchRefusals).mock.calls.at(-1)?.[0](refusal)));
    const texts = [/o remédio foi apagado em outro aparelho/, /continua guardado neste celular/];
    for (const text of texts) expect(screen.getByText(text)).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await userEvent.press(button('Entendi'));
    for (const text of texts) expect(screen.queryByText(text)).toBeNull();
  });
});

describe('cadastro', () => {
  it('abre vazio e, sem dados, diz o que falta e não grava', async () => {
    const result = await open('/medications/new');
    expect(auditAccessibility(result)).toEqual([]);
    for (const label of ['Nome do remédio', 'Quantidade', 'Observação (opcional)']) {
      expect(field(label)).toHaveDisplayValue('');
      expect(field(label).props.placeholder).toBeUndefined();
    }
    for (const name of ['Em horários fixos', 'A cada tantas horas', 'Se necessário']) expect(radio(name)).not.toBeChecked();

    await userEvent.press(button('Salvar'));
    expect(screen.getByText('Nada foi salvo. Falta conferir: nome, quantidade e quando você toma.')).toBeOnTheScreen();
    expect(add).not.toHaveBeenCalled();

    // Corrigir um campo tira só o aviso dele.
    await userEvent.type(field('Nome do remédio'), 'Remédio A');
    expect(screen.queryByText('Informe o nome do remédio.')).toBeNull();
    expect(screen.getByText('Informe a quantidade.')).toBeOnTheScreen();
  });

  it('horários fixos em alguns dias', async () => {
    const result = await open('/');
    await userEvent.press(tab('Remédios'));
    await userEvent.press(button('Cadastrar remédio'));
    await userEvent.type(field('Nome do remédio'), 'Remédio A');
    await userEvent.type(field('Quantidade'), '1 comprimido');
    await userEvent.press(radio('Em horários fixos'));

    // Fechar o relógio sem escolher deixa o horário vazio.
    jest.mocked(applyWindowTheme).mockClear();
    await userEvent.press(button('Horário 1, Escolher horário'));
    expect(mockPicker).toMatchObject({ mode: 'time', is24Hour: true });
    expect(jest.mocked(applyWindowTheme).mock.calls).toEqual([[false]]);
    await act(async () => mockPicker?.onDismiss?.());
    await choose('Horário 1, Escolher horário', 20, 5);
    await userEvent.press(button('Adicionar horário'));
    await userEvent.press(button('Adicionar horário'));
    await choose('Horário 2, Escolher horário', 8, 0);
    await userEvent.press(button('Remover horário 3'));
    await userEvent.press(radio('Só em alguns dias'));
    for (const name of ['segunda', 'sexta', 'terça', 'terça']) await userEvent.press(screen.getByRole('checkbox', { name }));
    expect(auditAccessibility(result)).toEqual([]);

    await userEvent.press(button('Salvar'));
    expect(add.mock.calls).toEqual([[
      'pessoa',
      { name: 'Remédio A', note: null, status: 'active' },
      { kind: 'fixed', doseLabel: '1 comprimido', times: ['08:00', '20:05'], weekdays: [2, 6], intervalHours: null, effectiveFrom: '2026-12-28T10:00', endDate: null },
    ]]);
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();

    // Cada abertura começa do zero.
    await userEvent.press(button('Cadastrar remédio'));
    expect(field('Nome do remédio')).toHaveDisplayValue('');
  });

  it('a cada 8 horas, com começo e fim, mostra os horários antes de salvar', async () => {
    const result = await open('/medications/new');
    await userEvent.type(field('Nome do remédio'), 'Remédio B');
    await userEvent.type(field('Quantidade'), '5 ml');
    await userEvent.press(radio('A cada tantas horas'));
    await userEvent.press(within(screen.getByLabelText('Intervalo')).getByRole('radio', { name: '8 horas' }));
    await choose('Primeiro horário, Escolher horário', 6, 0);
    expect(screen.getByText('Horários: 06:00, 14:00 e 22:00, todos os dias.')).toBeOnTheScreen();
    await userEvent.press(radio('Em outro dia'));
    await choose('Primeiro dia, Escolher dia', 2027, 1, 2);
    expect(mockPicker?.minimumDate).toEqual(new Date(2026, 11, 28));
    await userEvent.press(radio('Tem um último dia'));
    await choose('Último dia, Escolher dia', 2027, 1, 9);
    expect(mockPicker?.minimumDate).toEqual(new Date(2027, 0, 2));
    expect(button('Último dia, 09/01/2027')).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);

    await userEvent.press(button('Salvar'));
    expect(add.mock.calls[0]?.[2]).toMatchObject({ kind: 'interval', intervalHours: 8, effectiveFrom: '2027-01-02T00:00', endDate: '2027-01-09' });
  });

  it('no máximo 12 horários por remédio', async () => {
    await open('/medications/new');
    await userEvent.press(radio('Em horários fixos'));
    for (let count = 1; count < 12; count += 1) await userEvent.press(button('Adicionar horário'));
    expect(button('Horário 12, Escolher horário')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Adicionar horário' })).toBeNull();
    expect(screen.getByText('Cada remédio pode ter até 12 horários.')).toBeOnTheScreen();
  });

  it('se não der para salvar, diz e mantém o que foi escrito; um segundo toque não duplica', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail: (error: Error) => void = () => undefined;
    add.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    await open('/medications/new');
    await userEvent.type(field('Nome do remédio'), 'Remédio C');
    await userEvent.type(field('Quantidade'), '20 gotas');
    await userEvent.press(radio('Se necessário'));
    await userEvent.press(button('Salvar'));
    expect(button('Cancelar')).toBeDisabled();
    await userEvent.press(button('Salvar'));
    expect(add).toHaveBeenCalledTimes(1);

    await act(async () => fail(new Error('texto interno')));
    expect(screen.getByText('Não foi possível salvar. Tente de novo.')).toBeOnTheScreen();
    expect(field('Nome do remédio')).toHaveDisplayValue('Remédio C');
    await userEvent.press(button('Salvar'));
    expect(add).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
  });
});

describe('mudança', () => {
  const TWO: MedicationsList = {
    ...LIST,
    medications: [medication('A', 'Remédio A', { note: 'com água' }), medication('B', 'Remédio B')],
    schedules: [
      listed(version({ medicationId: 'A', doseLabel: '1 comprimido', times: ['08:00', '20:00'] })),
      listed(version({ medicationId: 'B', doseLabel: '5 ml', kind: 'interval', times: ['10:30', '22:30'], intervalHours: 12 })),
    ],
  };

  it('abrir o A e depois o B mostra os dados do B, e salvar não altera o A (RF-16)', async () => {
    const result = await open('/medications', TWO);
    await userEvent.press(button('Mudar, Remédio A'));
    expect(field('Observação (opcional)')).toHaveDisplayValue('com água');
    await userEvent.type(field('Nome do remédio'), ' mexido');
    await userEvent.press(button('Cancelar'));

    await userEvent.press(button('Mudar, Remédio B'));
    expect(field('Nome do remédio')).toHaveDisplayValue('Remédio B');
    expect(field('Quantidade')).toHaveDisplayValue('5 ml');
    expect(field('Observação (opcional)')).toHaveDisplayValue('');
    expect(radio('A cada tantas horas')).toBeChecked();
    expect(button('Primeiro horário, 10:30')).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await userEvent.type(field('Nome do remédio'), ' novo');
    await userEvent.press(button('Salvar'));
    expect(save.mock.calls).toEqual([['pessoa', 'B', { text: { name: 'Remédio B novo', note: null } }]]);
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
  });

  it('trocar de remédio na mesma tela, pelo endereço, também começa do zero', async () => {
    await open('/medications/A', TWO);
    await userEvent.type(field('Nome do remédio'), ' mexido');
    await act(async () => router.setParams({ id: 'B' }));
    expect(field('Nome do remédio')).toHaveDisplayValue('Remédio B');
    expect(field('Quantidade')).toHaveDisplayValue('5 ml');
  });

  it('com mais uma dose hoje, pergunta quando começa, sem opção marcada (RF-15)', async () => {
    const result = await open('/medications/A', TWO);
    expect(screen.queryByRole('radio', { name: 'Hoje' })).toBeNull();
    await choose('Horário 1, 08:00', 14, 0);
    await userEvent.press(button('Salvar'));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText('Nada foi salvo. Falta conferir: quando a mudança começa.')).toBeOnTheScreen();
    const now = () => radio('A partir de agora. Hoje ainda: 14:00 e 20:00');
    const tomorrow = () => radio('A partir de amanhã. Hoje ainda: 20:00');
    expect(now()).not.toBeChecked();
    expect(tomorrow()).not.toBeChecked();
    expect(auditAccessibility(result)).toEqual([]);

    // Mexer de novo na agenda tira a pergunta, com ou sem escolha; corrigir o nome, não.
    await userEvent.type(field('Quantidade'), 's');
    expect(screen.queryByText('Quando a mudança começa')).toBeNull();
    await userEvent.press(button('Salvar'));
    await userEvent.press(now());
    await userEvent.type(field('Nome do remédio'), 'a');
    expect(now()).toBeChecked();
    await choose('Horário 2, 20:00', 21, 0);
    expect(screen.queryByText('Quando a mudança começa')).toBeNull();
    await userEvent.press(button('Salvar'));
    await userEvent.press(radio('A partir de amanhã. Hoje ainda: 20:00'));
    await userEvent.press(button('Salvar'));
    expect(save.mock.calls).toMatchObject([['pessoa', 'A', { text: { name: 'Remédio Aa' }, schedules: [{ times: ['14:00', '21:00'], effectiveFrom: '2026-12-29T00:00' }] }]]);
  });

  it.each([
    ['a dose de hoje, tomada antes da hora', {}, true],
    ['a de ontem', { day: '2026-12-27' }, false],
    ['a de outro remédio', { medicationId: 'B' }, false],
  ])('já registrada %s: conta para a pergunta só se for deste remédio e de hoje', async (_name, change, isAsking) => {
    const night = version({ medicationId: 'A', times: ['20:00'] });
    await open('/medications/A', { ...TWO, schedules: [listed(night)] });
    const [expected] = expectedDoses([night], '2026-12-28', 'America/Sao_Paulo');
    const dose = recordOf({ ...(expected as ExpectedDose), ...change }, 'Remédio A', 'America/Sao_Paulo', { status: 'taken', takenAt: NOW, note: null });
    await act(async () =>
      jest.mocked(listenToDoses).mock.calls.at(-1)?.[2]({
        items: [{ ...dose, createdAt: NOW, updatedAt: NOW, isPending: false }], isConfirmed: true, unreadableCount: 0, isPartial: false,
      }),
    );
    await choose('Horário 1, 20:00', 14, 0);
    await userEvent.press(button('Salvar'));
    expect(screen.queryByText('Quando a mudança começa') !== null).toBe(isAsking);
    expect(save).toHaveBeenCalledTimes(isAsking ? 0 : 1);
  });

  it('a lista mostra a mudança que ainda vai começar', async () => {
    await open('/medications', {
      ...TWO,
      schedules: [...TWO.schedules, listed(version({ medicationId: 'A', doseLabel: '2 comprimidos', times: ['09:00'], effectiveFrom: '2026-12-29T00:00' }))],
    });
    expect(screen.getByText('Todos os dias: 08:00 e 20:00')).toBeOnTheScreen();
    expect(screen.getByText('A partir de 29/12/2026: 2 comprimidos. Todos os dias: 09:00')).toBeOnTheScreen();
  });

  it('encerrar pede confirmação e guarda só o encerramento (RF-17)', async () => {
    await open('/medications/A', TWO);
    await userEvent.type(field('Nome do remédio'), ' mexido');
    await userEvent.press(button('Encerrar uso'));
    expect(screen.getByRole('header', { name: 'Encerrar o uso de Remédio A?' })).toBeOnTheScreen();
    await userEvent.press(within(screen.getByLabelText('Encerrar o uso de Remédio A?')).getByRole('button', { name: 'Cancelar' }));
    expect(save).not.toHaveBeenCalled();

    await userEvent.press(button('Encerrar uso'));
    await userEvent.press(within(screen.getByLabelText('Encerrar o uso de Remédio A?')).getByRole('button', { name: 'Encerrar uso' }));
    expect(save.mock.calls).toEqual([['pessoa', 'A', { schedules: [stopVersion({ medicationId: 'A', doseLabel: '1 comprimido' }, '2026-12-28T10:00')] }]]);
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
  });

  it('se não der para encerrar, diz e continua na tela', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    save.mockRejectedValueOnce(new Error('texto interno'));
    await open('/medications/A', TWO);
    await userEvent.press(button('Encerrar uso'));
    await userEvent.press(within(screen.getByLabelText('Encerrar o uso de Remédio A?')).getByRole('button', { name: 'Encerrar uso' }));
    expect(screen.getByText('Não foi possível salvar. Tente de novo.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Mudar remédio' })).toBeOnTheScreen();
  });

  it('encerrado mostra só o nome e a observação até a pessoa retomar', async () => {
    const result = await open('/medications/A', { ...TWO, schedules: [...TWO.schedules, listed(stopped('2026-12-18T00:00'))] });
    expect(screen.queryByLabelText('Quantidade')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Encerrar uso' })).toBeNull();
    await userEvent.press(button('Retomar uso'));
    expect(field('Quantidade')).toHaveDisplayValue('1 comprimido');
    expect(radio('Hoje')).toBeChecked();
    expect(auditAccessibility(result)).toEqual([]);
    await userEvent.press(button('Salvar'));
    expect(save.mock.calls).toMatchObject([['pessoa', 'A', { schedules: [{ kind: 'fixed', times: ['08:00', '20:00'], effectiveFrom: '2026-12-28T10:00' }] }]]);
  });

  it('remédio que não existe mais: diz, sem afirmar isso antes de o servidor responder', async () => {
    await open('/medications/Z', { ...TWO, isConfirmed: false });
    expect(screen.getByText('Carregando…')).toBeOnTheScreen();
    await answer({ ...TWO, medications: [medication('Z', 'Sumindo', { status: 'deleting' })] });
    expect(screen.getByText(/^Este remédio não está disponível\./)).toBeOnTheScreen();
    await userEvent.press(button('Voltar'));
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
  });
});

describe('apagar', () => {
  const ONE: MedicationsList = {
    ...LIST,
    medications: [medication('A', 'Remédio A'), medication('B', 'Remédio B')],
    schedules: ['A', 'B'].map((id) => listed(version({ medicationId: id }))),
  };
  const dialog = () => within(screen.getByLabelText('Apagar Remédio A?'));
  const offline = Object.assign(new Error('texto interno'), { code: 'unavailable' });
  const count = jest.mocked(countDoses);
  const check = jest.mocked(canMarkForDeletion);
  const mark = jest.mocked(markForDeletion);
  const erase = jest.mocked(eraseMarkedMedication);

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    count.mockReset().mockResolvedValue(12);
    check.mockReset().mockResolvedValue(true);
    mark.mockReset().mockResolvedValue(undefined);
    erase.mockReset().mockResolvedValue(undefined);
  });

  it.each([
    [12, 'O remédio, os horários e 12 registros de dose serão apagados. Não dá para desfazer.'],
    [1, 'O remédio, os horários e 1 registro de dose serão apagados. Não dá para desfazer.'],
    [0, 'O remédio e os horários serão apagados. Ele não tem nenhum registro de dose. Não dá para desfazer.'],
    [null, 'O remédio, os horários e todo o histórico de doses dele serão apagados. Não dá para desfazer.'],
  ])('diz o que será apagado: %s registros', async (doses, text) => {
    if (doses === null) count.mockRejectedValue(offline);
    else count.mockResolvedValue(doses);
    const result = await open('/medications/A', ONE);
    await userEvent.press(button('Apagar remédio'));
    expect(count).toHaveBeenCalledWith('pessoa', 'A');
    expect(dialog().getByText(`${text} Para só parar de tomar e guardar o histórico, encerre o uso.`)).toBeOnTheScreen();
    expect(auditAccessibility(result)).toEqual([]);
    await userEvent.press(dialog().getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Apagar Remédio A?')).toBeNull();
    expect([check, mark, erase].flatMap(({ mock }) => mock.calls)).toEqual([]);
  });

  it('oferece encerrar o uso, que ainda pede a própria confirmação', async () => {
    await open('/medications/A', ONE);
    await userEvent.press(button('Apagar remédio'));
    await userEvent.press(dialog().getByRole('button', { name: 'Encerrar uso' }));
    expect(screen.queryByLabelText('Apagar Remédio A?')).toBeNull();
    expect(screen.getByLabelText('Encerrar o uso de Remédio A?')).toBeOnTheScreen();
    expect([mark.mock.calls, save.mock.calls]).toEqual([[], []]);
  });

  it('encerrado, a confirmação não oferece encerrar', async () => {
    await open('/medications/A', { ...ONE, schedules: [listed(stopped('2026-12-20T00:00'))] });
    await userEvent.press(button('Apagar remédio'));
    expect(dialog().queryByRole('button', { name: 'Encerrar uso' })).toBeNull();
    expect(dialog().queryByText(/encerre o uso/)).toBeNull();
  });

  it('confirmado: marca, sai da lista na hora e apaga o resto', async () => {
    let finishErasing: () => void = () => undefined;
    erase.mockImplementation(() => new Promise((resolve) => { finishErasing = resolve; }));
    await open('/medications', ONE);
    await userEvent.press(button('Mudar, Remédio A'));
    await userEvent.press(button('Apagar remédio'));
    await userEvent.press(dialog().getByRole('button', { name: 'Apagar para sempre' }));
    expect(mark.mock.calls).toEqual([['pessoa', 'A']]);
    expect(erase.mock.calls).toEqual([['pessoa', 'A']]);
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
    expect(screen.getByText(/^Apagando um remédio e o histórico dele\./)).toBeOnTheScreen();
    // A lista que chega ainda pode ser a de antes da marca.
    await answer({ ...ONE });
    expect(screen.queryByText('Remédio A')).toBeNull();
    expect(screen.getByText('Remédio B')).toBeOnTheScreen();

    await act(async () => finishErasing());
    await answer({ ...ONE, medications: ONE.medications.slice(1), schedules: ONE.schedules.slice(1) });
    expect(screen.queryByText(/^Apagando um remédio/)).toBeNull();
    expect(erase).toHaveBeenCalledTimes(1);
  });

  it('se a lista souber antes da resposta, a tela não diz que foi em outro aparelho', async () => {
    let finishMarking: () => void = () => undefined;
    mark.mockImplementation(() => new Promise((resolve) => { finishMarking = resolve; }));
    await open('/', ONE);
    await userEvent.press(tab('Remédios'));
    await userEvent.press(button('Mudar, Remédio A'));
    await userEvent.press(button('Apagar remédio'));
    await userEvent.press(dialog().getByRole('button', { name: 'Apagar para sempre' }));
    for (const name of ['Cancelar', 'Encerrar uso']) expect(dialog().getByRole('button', { name })).toBeDisabled();
    await answer({ ...ONE, medications: [medication('A', 'Remédio A', { status: 'deleting' }), ...ONE.medications.slice(1)] });
    expect(screen.getByText('Você apagou este remédio.')).toBeOnTheScreen();
    // Quem já voltou por conta própria não volta duas telas.
    await userEvent.press(button('Voltar'));
    await act(async () => finishMarking());
    expect(screen.getByRole('header', { name: 'Remédios' })).toBeOnTheScreen();
  });

  it.each<[string, () => unknown, string]>([
    ['sem internet', () => check.mockRejectedValueOnce(offline), 'Para apagar o remédio, é preciso estar conectado à internet. Nada foi apagado.'],
    ['recusa antes da marca', () => check.mockRejectedValueOnce(new Error('texto interno')), 'Não foi possível apagar o remédio. Nada foi apagado. Tente de novo.'],
    ['recusa da marca', () => mark.mockRejectedValueOnce(new Error('texto interno')), 'Não foi possível apagar o remédio. Nada foi apagado. Tente de novo.'],
    ['marca sem resposta', () => mark.mockRejectedValueOnce(offline), 'O servidor não respondeu. Verifique a conexão e tente de novo.'],
  ])('%s: diz, continua na tela e deixa tentar de novo', async (_name, fail, text) => {
    fail();
    await open('/medications/A', ONE);
    await userEvent.press(button('Apagar remédio'));
    await userEvent.press(dialog().getByRole('button', { name: 'Apagar para sempre' }));
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(field('Nome do remédio')).toHaveDisplayValue('Remédio A');
    expect(erase).not.toHaveBeenCalled();
    await userEvent.press(button('Apagar remédio'));
    expect(screen.queryByText(text)).toBeNull();
    await userEvent.press(dialog().getByRole('button', { name: 'Apagar para sempre' }));
    expect(erase).toHaveBeenCalledTimes(1);
  });

  it('já apagado em outro aparelho sem a lista saber: não marca de novo, e some do mesmo jeito', async () => {
    check.mockResolvedValue(false);
    await open('/medications', ONE);
    await userEvent.press(button('Mudar, Remédio A'));
    await userEvent.press(button('Apagar remédio'));
    await userEvent.press(dialog().getByRole('button', { name: 'Apagar para sempre' }));
    expect(mark).not.toHaveBeenCalled();
    expect(screen.queryByText('Remédio A')).toBeNull();
    expect(screen.getByText('Remédio B')).toBeOnTheScreen();
  });

  it('se não deu para apagar aqui e outro aparelho apaga, a tela não diz que foi a pessoa', async () => {
    check.mockRejectedValueOnce(offline);
    await open('/medications/A', ONE);
    await userEvent.press(button('Apagar remédio'));
    await userEvent.press(dialog().getByRole('button', { name: 'Apagar para sempre' }));
    await answer({ ...ONE, medications: ONE.medications.slice(1) });
    expect(screen.getByText(/^Este remédio não está disponível\./)).toBeOnTheScreen();
  });

  it('exclusão que parou no meio continua ao abrir, quando o servidor responde', async () => {
    const half = { ...ONE, medications: [medication('A', 'Remédio A', { status: 'deleting' }), ...ONE.medications.slice(1)] };
    await open('/medications', { ...half, isConfirmed: false });
    expect(screen.queryByText('Remédio A')).toBeNull();
    expect(erase).not.toHaveBeenCalled();
    await answer(half);
    expect(erase.mock.calls).toEqual([['pessoa', 'A']]);
  });
});
