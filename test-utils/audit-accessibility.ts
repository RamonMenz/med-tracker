import type { RenderResult } from '@testing-library/react-native';

type Element = RenderResult['container'];

const childrenOf = (element: Element): Element[] =>
  element.children.filter((child): child is Element => typeof child !== 'string');

const textOf = (element: Element): string =>
  element.children.map((child) => (typeof child === 'string' ? child : textOf(child))).join('');

/** Procura, na tela inteira, o que se toca sem papel ou sem nome, e texto com a escala da fonte travada. */
export function auditAccessibility({ container }: RenderResult): string[] {
  const failures: string[] = [];

  function visit(element: Element): void {
    const { props, type } = element;
    const name: string = props.accessibilityLabel ?? textOf(element);
    const isTouchable = [props.onPress, props.onLongPress, props.onClick].some((handler) => typeof handler === 'function');

    if (isTouchable && !props.accessibilityRole) failures.push(`"${name}" se toca, mas não tem papel`);
    if ((isTouchable || type === 'TextInput') && !name.trim()) failures.push(`${type} sem nome`);
    if (props.allowFontScaling === false || props.maxFontSizeMultiplier) failures.push(`"${name}" trava a letra do sistema`);

    childrenOf(element).forEach(visit);
  }

  childrenOf(container).forEach(visit);
  return failures;
}
