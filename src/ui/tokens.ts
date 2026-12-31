// The only place where colours and shapes are defined (design spec section 5).

export const colors = {
  ink: '#2D2A32',
  bg: '#FFFBEF',
  surface: '#FFFFFF',
  yellow: '#FFD84D',
  blue: '#4D96FF',
  green: '#6BCB77',
  red: '#FF7B7B',
  purple: '#C79BFF',
  link: '#2F6FE0',
  mutedLine: '#B9B5AE',
  mutedText: '#A9A59E',
  alertBg: '#FFE1E1',
  hover: '#F3EEDD',
  activeLine: '#FFF3BF',
  guide: '#D9D2BD',
  focus: '#BFD9FF',
  dots: '#E9E2CF',
  shade: 'rgba(45,42,50,.42)',
} as const;

export const BRANCH_COLORS = [colors.green, colors.red, colors.blue, colors.purple] as const;

export const FONT_FAMILY = "'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif";

export const MONO_FONT_FAMILY =
  "'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Menlo', 'Consolas', monospace";

/** Pixel values. */
export const shape = {
  lineCard: 2.5,
  lineControl: 2,
  shadowCard: 4,
  shadowControl: 2,
  shadowNode: 3,
  radiusCard: 16,
  radiusField: 12,
  radiusItem: 10,
  radiusNode: 10,
  radiusPill: 999,
  ringFocus: 4,
  lineDot: 1.5,
  lineGuide: 2,
} as const;

const kebab = (name: string) => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

export function cssVariables(): Record<string, string> {
  const variables: Record<string, string> = {
    '--mm-font': FONT_FAMILY,
    '--mm-font-mono': MONO_FONT_FAMILY,
  };
  Object.entries(colors).forEach(([name, value]) => {
    variables[`--mm-${kebab(name)}`] = value;
  });
  Object.entries(shape).forEach(([name, value]) => {
    variables[`--mm-${kebab(name)}`] = `${value}px`;
  });
  return variables;
}

export function applyTokens(element: HTMLElement): void {
  Object.entries(cssVariables()).forEach(([name, value]) => {
    element.style.setProperty(name, value);
  });
}
