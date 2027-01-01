import { describe, expect, it } from 'vitest';
import { applyTokens, BRANCH_COLORS, colors, cssVariables, FONT_FAMILY, MONO_FONT_FAMILY, shape } from './tokens';

describe('tokens', () => {
  it('matches the colours of the icon palette spec', () => {
    expect(colors).toEqual({
      ink: '#353B43',
      bg: '#F4F8FA',
      surface: '#FFFFFF',
      yellow: '#F6D509',
      blue: '#1C79AD',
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
    });
    expect(BRANCH_COLORS).toEqual(['#6BCB77', '#FF7B7B', '#6FB1D6', '#C79BFF']);
    expect(FONT_FAMILY).toBe("'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif");
    expect(MONO_FONT_FAMILY).toBe(
      "'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Menlo', 'Consolas', monospace"
    );
    expect(shape).toEqual({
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
    });
  });

  it('exposes every colour, shape and the font as kebab-cased css variables', () => {
    const vars = cssVariables();
    expect(vars['--mm-ink']).toBe('#353B43');
    expect(vars['--mm-active-line']).toBe('#FDF5B8');
    expect(vars['--mm-line-card']).toBe('2.5px');
    expect(vars['--mm-radius-card']).toBe('16px');
    expect(vars['--mm-shadow-node']).toBe('3px');
    expect(vars['--mm-font']).toBe(FONT_FAMILY);
    expect(vars['--mm-font-mono']).toBe(MONO_FONT_FAMILY);
    expect(Object.keys(vars)).toHaveLength(
      Object.keys(colors).length + Object.keys(shape).length + 2
    );
  });

  it('applies each variable to the element', () => {
    const applied: Record<string, string> = {};
    const element = {
      style: {
        setProperty: (key: string, value: string) => {
          applied[key] = value;
        },
      },
    } as unknown as HTMLElement;
    applyTokens(element);
    expect(applied).toEqual(cssVariables());
  });
});
