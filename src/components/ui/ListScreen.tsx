import { FlatList, type FlatListProps } from 'react-native';

import { tokens } from '@/theme/tokens';

import { ScreenFrame } from './ScreenFrame';

/**
 * Uma aba com lista longa: só o que está perto da tela é desenhado. O espaço entre os itens vai em cada um: com `gap`,
 * ele mudaria conforme a lista troca itens por espaço vazio, e a rolagem pularia.
 */
export function ListScreen<Item>(props: FlatListProps<Item>) {
  return (
    <ScreenFrame isTab>
      <FlatList contentContainerStyle={[tokens.page, tokens.screen, { gap: 0 }]} {...props} />
    </ScreenFrame>
  );
}
