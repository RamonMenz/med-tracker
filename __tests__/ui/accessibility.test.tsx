import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Pressable, Text as RNText, TextInput } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Feedback } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { CheckIcon } from '@/components/ui/icons';
import { Text } from '@/components/ui/Text';
import { Toggle } from '@/components/ui/Toggle';

import { auditAccessibility } from '../../test-utils/audit-accessibility';

// As peças são montadas sem navegação: a tela delas está sempre à frente.
jest.mock('expo-router', () => ({ useIsFocused: () => true }));

const noop = () => undefined;

test('títulos são cabeçalhos; o resto do texto, não', async () => {
  await render(
    <>
      <Text variant="title">Hoje</Text>
      <Text variant="section">Manhã</Text>
      <Text>Corpo</Text>
    </>,
  );

  expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual(['Hoje', 'Manhã']);
});

describe('Button', () => {
  test('tem papel e nome, e avisa o toque', async () => {
    const handlePress = jest.fn();
    await render(<Button label="Tomei" icon={CheckIcon} onPress={handlePress} />);

    await userEvent.press(screen.getByRole('button', { name: 'Tomei' }));

    expect(handlePress).toHaveBeenCalledTimes(1);
  });

  test('pode dizer a que se refere, sem mudar o que se vê', async () => {
    await render(<Button label="Tomei" accessibilityLabel="Tomei, Remédio A, 08:00" />);

    expect(screen.getByRole('button', { name: 'Tomei, Remédio A, 08:00' })).toHaveTextContent('Tomei');
  });

  test.each([
    { state: { disabled: true }, name: 'desabilitado', busy: false },
    { state: { loading: true }, name: 'ocupado', busy: true },
  ])('$name: anuncia o estado e ignora o toque', async ({ state, busy }) => {
    const handlePress = jest.fn();
    await render(<Button label="Salvar" {...state} onPress={handlePress} />);

    const button = screen.getByRole('button', { name: 'Salvar', disabled: true, busy });
    await userEvent.press(button);

    expect(handlePress).not.toHaveBeenCalled();
  });
});

describe('Field', () => {
  test('o rótulo é o nome do campo', async () => {
    const handleChange = jest.fn();
    await render(<Field label="Nome do remédio" onChangeText={handleChange} />);

    await fireEvent.changeText(screen.getByLabelText('Nome do remédio'), 'Remédio A');

    expect(handleChange).toHaveBeenCalledWith('Remédio A');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('o erro é anunciado e fica ligado ao campo', async () => {
    await render(<Field label="Nome do remédio" error="Escreva o nome." />);

    expect(screen.getByRole('alert')).toHaveTextContent('Escreva o nome.');
    expect(screen.getByLabelText('Nome do remédio').props.accessibilityHint).toBe('Escreva o nome.');
  });
});

test('Feedback é anunciado', async () => {
  await render(<Feedback tone="success" message="Registro salvo." />);

  expect(screen.getByRole('alert')).toHaveTextContent('Registro salvo.');
});

test('Toggle diz se está ligado e pede o contrário ao toque', async () => {
  const handleChange = jest.fn();
  await render(<Toggle label="Lembretes" value onChange={handleChange} />);

  await userEvent.press(screen.getByRole('switch', { name: 'Lembretes', checked: true }));

  expect(handleChange).toHaveBeenCalledWith(false);
});

describe('ConfirmDialog', () => {
  const dialog = { visible: true, title: 'Apagar remédio?', message: 'Remédio A será apagado.', confirmLabel: 'Apagar remédio' };

  test('cancelar vem antes de confirmar, e cada botão faz só o seu', async () => {
    const handleConfirm = jest.fn();
    const handleCancel = jest.fn();
    await render(<ConfirmDialog {...dialog} isDestructive onConfirm={handleConfirm} onCancel={handleCancel} />);

    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual(['Cancelar', 'Apagar remédio']);

    await userEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(handleCancel).toHaveBeenCalledTimes(1);
    expect(handleConfirm).not.toHaveBeenCalled();

    await userEvent.press(screen.getByRole('button', { name: 'Apagar remédio' }));
    expect(handleConfirm).toHaveBeenCalledTimes(1);
  });

  test('o botão Voltar cancela, menos durante a ação', async () => {
    const handleCancel = jest.fn();
    const props = { ...dialog, onConfirm: noop, onCancel: handleCancel };
    const { rerender } = await render(<ConfirmDialog {...props} />);
    const back = () => fireEvent(screen.getByLabelText(dialog.title), 'requestClose');

    await back();
    expect(handleCancel).toHaveBeenCalledTimes(1);

    await rerender(<ConfirmDialog {...props} isBusy />);
    await back();
    expect(handleCancel).toHaveBeenCalledTimes(1);
  });
});

test('nenhuma peça tem alvo sem papel ou nome, nem trava a letra', async () => {
  const result = await render(
    <>
      <Button label="Salvar" />
      <Field label="Nome" error="Escreva o nome." />
      <Toggle label="Lembretes" value={false} onChange={noop} />
      <ConfirmDialog visible title="Sair?" message="Você sairá da conta." confirmLabel="Sair" onConfirm={noop} onCancel={noop} />
    </>,
  );

  expect(auditAccessibility(result)).toEqual([]);
});

test('a auditoria enxerga os três problemas', async () => {
  const result = await render(
    <>
      <Pressable onPress={noop}>
        <RNText>Salvar</RNText>
      </Pressable>
      <TextInput />
      <RNText allowFontScaling={false}>Fixo</RNText>
    </>,
  );

  expect(auditAccessibility(result)).toEqual([
    '"Salvar" se toca, mas não tem papel',
    'TextInput sem nome',
    '"Fixo" trava a letra do sistema',
  ]);
});
