import { describe, expect, it } from 'vitest';
import { applyTokens, BRANCH_COLORS, colors, cssVariables, FONT_FAMILY, MONO_FONT_FAMILY, shape } from './tokens';

describe('tokens', () => {
  it('matches the colours of spec section 5', () => {
    expect(colors).toEqual({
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
    });
    expect(BRANCH_COLORS).toEqual(['#6BCB77', '#FF7B7B', '#4D96FF', '#C79BFF']);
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
    expect(vars['--mm-ink']).toBe('#2D2A32');
    expect(vars['--mm-active-line']).toBe('#FFF3BF');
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
