import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Feedback } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { CheckIcon } from '@/components/ui/icons';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { Toggle } from '@/components/ui/Toggle';
import { useThemePreference } from '@/features/theme/ThemePreferenceProvider';

/** Todas as peças de tela juntas. O workflow a copia para `app/` só no APK de teste. */
export default function ShowcaseRoute() {
  const { setPreference } = useThemePreference();
  const [areRemindersOn, setAreRemindersOn] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [confirmations, setConfirmations] = useState(0);

  return (
    <Screen>
      <Text variant="title">Mostruário</Text>
      <Text variant="caption">{`Confirmações: ${confirmations}`}</Text>
      <Card>
        <Button label="Tema automático" variant="secondary" onPress={() => setPreference('system')} />
        <Button label="Tema claro" variant="secondary" onPress={() => setPreference('light')} />
        <Button label="Tema escuro" variant="secondary" onPress={() => setPreference('dark')} />
      </Card>
      <Card>
        <Text variant="section">Remédio A</Text>
        <Button label="Tomei" size="lg" icon={CheckIcon} />
        <Button label="Adiar" variant="ghost" />
        <Button label="Indisponível" disabled />
        <Button label="Apagar remédio" variant="destructive" onPress={() => setIsDialogOpen(true)} />
      </Card>
      <Card>
        <DateTimeField label="Horário" mode="time" value={null} onChange={() => undefined} />
        <DateTimeField label="Dia" mode="date" value={null} onChange={() => undefined} />
        <OptionGroup label="Dias" role="group" isInline>
          <Option role="checkbox" label="seg" accessibilityLabel="segunda" isSelected onPress={() => undefined} />
          <Option role="radio" label="8 horas" isSelected={false} onPress={() => undefined} />
        </OptionGroup>
      </Card>
      <Card>
        <Toggle label="Lembretes neste aparelho" value={areRemindersOn} onChange={setAreRemindersOn} />
        <Feedback tone="success" message="Registro salvo." />
        <Field label="Quantidade" error="Escreva a quantidade, por exemplo: 1 comprimido." />
        <Field label="Nome do remédio" placeholder="Como está na caixa" />
      </Card>
      <ConfirmDialog
        visible={isDialogOpen}
        title="Apagar o Remédio A?"
        message="O remédio e os registros dele serão apagados."
        confirmLabel="Apagar tudo"
        isDestructive
        onCancel={() => setIsDialogOpen(false)}
        onConfirm={() => {
          setConfirmations(confirmations + 1);
          setIsDialogOpen(false);
        }}
      />
    </Screen>
  );
}
