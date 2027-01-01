// The only place where colours and shapes are defined. The colours follow the icon
// (docs/superpowers/specs/2027-01-01-icon-palette-design.md).

export const colors = {
  ink: '#353B43',
  bg: '#F4F8FA',
  surface: '#FFFFFF',
  yellow: '#F6D509',
  blue: '#1C79AD',
  // A lighter blue for branches: ink text on `blue` itself is too hard to read.
  sky: '#6FB1D6',
  green: '#6BCB77',
  red: '#FF7B7B',
  purple: '#C79BFF',
  link: '#1C79AD',
  mutedLine: '#A1B4BC',
  mutedText: '#94A3AB',
  alertBg: '#FFE1E1',
  hover: '#E4EDF2',
  activeLine: '#FDF5B8',
  guide: '#C9D5DB',
  focus: '#A9D0E6',
  dots: '#DCE5EA',
  shade: 'rgba(53,59,67,.42)',
} as const;

export const BRANCH_COLORS = [colors.green, colors.red, colors.sky, colors.purple] as const;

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
