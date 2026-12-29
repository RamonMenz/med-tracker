import { Platform } from 'react-native';

/** Marcas que o leitor de tela do navegador usa e que os tipos do React Native não têm. */
type WebProps = Record<string, string | number | boolean>;

const onWeb = (props: WebProps): WebProps => (Platform.OS === 'web' ? props : {});

export const mainLandmark = (): WebProps => onWeb({ role: 'main' });

/** 1 é o título da tela; 2, o de uma seção ou diálogo. */
export const headingLevel = (level: 1 | 2): WebProps => onWeb({ 'aria-level': level });

/** A barra de espaço marca uma opção. O react-native-web só a trata em botões. */
export const pressOnSpace = (onPress: () => void): object =>
  Platform.OS === 'web'
    ? {
        onKeyDown: (event: { key: string; preventDefault: () => void }) => {
          if (event.key !== ' ') return;
          event.preventDefault();
          onPress();
        },
      }
    : {};

/** Liga o campo à mensagem de erro, lida de novo por quem volta a ele. */
export const invalidField = (errorId: string, message: string): WebProps =>
  Platform.OS === 'web' ? { 'aria-invalid': true, 'aria-describedby': errorId } : { accessibilityHint: message };
