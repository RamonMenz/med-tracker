import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FilterIcon } from '@/components/ui/icons';
import { Option } from '@/components/ui/Option';
import { OptionGroup } from '@/components/ui/OptionGroup';
import type { FilterOption } from '@/features/doses/useHistoryFilter';

export interface HistoryFilterProps {
  options: FilterOption[];
  /** `null`: todos. */
  chosen: FilterOption | null;
  onChoose: (id: string | null) => void;
}

/** O botão diz sempre o que está sendo mostrado: com o filtro esquecido, pareceria faltar dose. */
export function HistoryFilter({ options, chosen, onChoose }: HistoryFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  // Com um remédio só, não há o que escolher.
  if (options.length < 2 && chosen === null) return null;

  function handleChoose(id: string | null) {
    onChoose(id);
    close();
  }

  return (
    <>
      <Button
        label={chosen === null ? 'Todos os remédios' : `Só ${chosen.name}`}
        accessibilityLabel={`Filtrar por remédio. Mostrando ${chosen === null ? 'todos os remédios' : `só ${chosen.name}`}`}
        icon={FilterIcon}
        variant="secondary"
        onPress={() => setIsOpen(true)}
      />
      <Dialog visible={isOpen} title="Filtrar por remédio" onRequestClose={close}>
        <OptionGroup label="Mostrar no Histórico" role="radiogroup">
          <Option role="radio" label="Todos os remédios" isSelected={chosen === null} onPress={() => handleChoose(null)} />
          {options.map(({ id, name, detail }) => (
            <Option key={id} role="radio" label={name} detail={detail} isSelected={chosen?.id === id} onPress={() => handleChoose(id)} />
          ))}
        </OptionGroup>
        <Button label="Cancelar" variant="ghost" onPress={close} />
      </Dialog>
    </>
  );
}
