import { describe, expect, it } from 'vitest';
import {
  activePreset,
  clampRatio,
  DEFAULT_LAYOUT,
  gridFractions,
  LAYOUT_KEY,
  LAYOUT_PRESETS,
  layoutsEqual,
  MAX_RATIO,
  MIN_RATIO,
  presetLayout,
  ratioFromPointer,
  readLayout,
  STEP_RATIO,
  stepRatio,
  writeLayout,
  type Layout,
} from './layout';

function mapStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('clampRatio', () => {
  it('keeps values inside [MIN_RATIO, MAX_RATIO]', () => {
    expect(clampRatio(0.5)).toBe(0.5);
    expect(clampRatio(MIN_RATIO)).toBe(MIN_RATIO);
    expect(clampRatio(MAX_RATIO)).toBe(MAX_RATIO);
  });

  it('clamps below MIN_RATIO and above MAX_RATIO', () => {
    expect(clampRatio(0.05)).toBe(MIN_RATIO);
    expect(clampRatio(0.95)).toBe(MAX_RATIO);
  });

  it('falls back to default ratio on non-finite values', () => {
    expect(clampRatio(Number.NaN)).toBeCloseTo(1 / 3, 6);
    expect(clampRatio(Number.POSITIVE_INFINITY)).toBeCloseTo(1 / 3, 6);
    expect(clampRatio(Number.NEGATIVE_INFINITY)).toBeCloseTo(1 / 3, 6);
  });

  it('enforces MIN_PANE_PX (160px) when container is wide enough', () => {
    // 160 / 800 = 0.2 > 0.15
    expect(clampRatio(0.16, 800)).toBeCloseTo(0.2, 6);
    expect(clampRatio(0.84, 800)).toBeCloseTo(0.8, 6);
    expect(clampRatio(0.5, 800)).toBe(0.5);
  });

  it('falls back to ratio-only bounds on narrow containers without inverting min/max', () => {
    // 160 / 280 > 0.5 -> ignore pixel floor, keep [0.15, 0.85]
    expect(clampRatio(0.1, 280)).toBe(MIN_RATIO);
    expect(clampRatio(0.9, 280)).toBe(MAX_RATIO);
    expect(clampRatio(0.4, 280)).toBe(0.4);
  });

  it('ignores non-positive or non-finite container widths', () => {
    expect(clampRatio(0.16, 0)).toBe(0.16);
    expect(clampRatio(0.16, -500)).toBe(0.16);
    expect(clampRatio(0.16, Number.NaN)).toBe(0.16);
  });
});

describe('presets and equality', () => {
  it('lists the four presets in menu order', () => {
    expect(LAYOUT_PRESETS).toEqual(['focusMindmap', 'focusText', 'mindmapOnly', 'textOnly']);
  });

  it('maps presets to layouts and back within PRESET_TOLERANCE', () => {
    expect(presetLayout('focusMindmap')).toEqual({ kind: 'split', ratio: 1 / 3 });
    expect(presetLayout('focusText')).toEqual({ kind: 'split', ratio: 2 / 3 });
    expect(presetLayout('mindmapOnly')).toEqual({ kind: 'mindmapOnly' });
    expect(presetLayout('textOnly')).toEqual({ kind: 'textOnly' });

    expect(activePreset({ kind: 'split', ratio: 0.3333 })).toBe('focusMindmap');
    expect(activePreset({ kind: 'split', ratio: 0.6667 })).toBe('focusText');
    expect(activePreset({ kind: 'split', ratio: 1 / 3 + 0.004 })).toBe('focusMindmap');
    expect(activePreset({ kind: 'split', ratio: 1 / 3 + 0.006 })).toBeNull();
    expect(activePreset({ kind: 'split', ratio: 0.5 })).toBeNull();
    expect(activePreset({ kind: 'mindmapOnly' })).toBe('mindmapOnly');
    expect(activePreset({ kind: 'textOnly' })).toBe('textOnly');
  });

  it('compares layouts with layoutsEqual', () => {
    expect(layoutsEqual({ kind: 'mindmapOnly' }, { kind: 'mindmapOnly' })).toBe(true);
    expect(layoutsEqual({ kind: 'mindmapOnly' }, { kind: 'textOnly' })).toBe(false);
    expect(layoutsEqual({ kind: 'split', ratio: 0.5 }, { kind: 'mindmapOnly' })).toBe(false);
    expect(layoutsEqual({ kind: 'split', ratio: 0.5 }, { kind: 'split', ratio: 0.5 })).toBe(true);
    expect(layoutsEqual({ kind: 'split', ratio: 0.5 }, { kind: 'split', ratio: 0.5 + 1e-7 })).toBe(
      true
    );
    expect(layoutsEqual({ kind: 'split', ratio: 0.5 }, { kind: 'split', ratio: 0.51 })).toBe(false);
  });
});

describe('ratioFromPointer and stepRatio', () => {
  it('computes ratio centered on the handle and clamps edges', () => {
    // container: left=100, width=1014, handle=14 -> available=1000
    expect(ratioFromPointer(607, 100, 1014, 14)).toBeCloseTo(0.5, 6);
    expect(ratioFromPointer(100, 100, 1014, 14)).toBeCloseTo(0.16, 6); // 160 / 1000
    expect(ratioFromPointer(1200, 100, 1014, 14)).toBeCloseTo(0.84, 6); // 1 - 160 / 1000
  });

  it('returns null when container cannot fit handle or inputs are non-finite', () => {
    expect(ratioFromPointer(100, 0, 14, 14)).toBeNull();
    expect(ratioFromPointer(100, 0, 10, 14)).toBeNull();
    expect(ratioFromPointer(Number.NaN, 0, 1000, 14)).toBeNull();
  });

  it('steps ratio by delta and clamps to bounds', () => {
    expect(stepRatio(0.5, STEP_RATIO)).toBeCloseTo(0.55, 6);
    expect(stepRatio(0.5, -STEP_RATIO)).toBeCloseTo(0.45, 6);
    expect(stepRatio(0.16, -STEP_RATIO)).toBe(MIN_RATIO);
    expect(stepRatio(0.84, STEP_RATIO)).toBe(MAX_RATIO);
    expect(stepRatio(0.22, -STEP_RATIO, 800)).toBeCloseTo(0.2, 6);
  });
});

describe('gridFractions', () => {
  it('formats rounded CSS fr strings summing to 1.0000fr', () => {
    expect(gridFractions(1 / 3)).toEqual({ editor: '0.3333fr', map: '0.6667fr' });
    expect(gridFractions(2 / 3)).toEqual({ editor: '0.6667fr', map: '0.3333fr' });
    expect(gridFractions(0.5)).toEqual({ editor: '0.5000fr', map: '0.5000fr' });
    expect(gridFractions(0)).toEqual({ editor: '0.1500fr', map: '0.8500fr' });
    expect(gridFractions(0.15005)).toEqual({ editor: '0.1500fr', map: '0.8500fr' });
    expect(gridFractions(0.15625)).toEqual({ editor: '0.1563fr', map: '0.8437fr' });
  });
});

describe('readLayout and writeLayout', () => {
  it('writes exact string formats under the layout key and round-trips all states', () => {
    const storage = mapStorage();

    expect(writeLayout(storage, presetLayout('focusMindmap'))).toBe(true);
    expect(storage.data.get(LAYOUT_KEY)).toBe('split:0.3333');
    expect(activePreset(readLayout(storage))).toBe('focusMindmap');

    expect(writeLayout(storage, presetLayout('focusText'))).toBe(true);
    expect(storage.data.get(LAYOUT_KEY)).toBe('split:0.6667');
    expect(activePreset(readLayout(storage))).toBe('focusText');

    expect(writeLayout(storage, { kind: 'split', ratio: 0.4256 })).toBe(true);
    expect(storage.data.get(LAYOUT_KEY)).toBe('split:0.4256');
    expect(readLayout(storage)).toEqual({ kind: 'split', ratio: 0.4256 });

    expect(writeLayout(storage, { kind: 'split', ratio: 0.05 })).toBe(true);
    expect(storage.data.get(LAYOUT_KEY)).toBe('split:0.1500');
    expect(readLayout(storage)).toEqual({ kind: 'split', ratio: 0.15 });

    expect(writeLayout(storage, { kind: 'mindmapOnly' })).toBe(true);
    expect(storage.data.get(LAYOUT_KEY)).toBe('mindmapOnly');
    expect(readLayout(storage)).toEqual({ kind: 'mindmapOnly' });

    expect(writeLayout(storage, { kind: 'textOnly' })).toBe(true);
    expect(storage.data.get(LAYOUT_KEY)).toBe('textOnly');
    expect(readLayout(storage)).toEqual({ kind: 'textOnly' });
  });

  it.each([
    ['missing', null],
    ['empty', ''],
    ['unknown string', 'wide'],
    ['missing ratio', 'split:'],
    ['non-numeric ratio', 'split:abc'],
    ['too small ratio', 'split:0.1'],
    ['too large ratio', 'split:0.9'],
    ['NaN ratio', 'split:NaN'],
    ['Infinity ratio', 'split:Infinity'],
    ['whitespace ratio', 'split: 0.5'],
  ])('falls back to DEFAULT_LAYOUT for %s', (_, raw) => {
    const storage = { getItem: () => raw };
    expect(readLayout(storage)).toEqual(DEFAULT_LAYOUT);
  });

  it('absorbs storage exceptions on read and write', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const next: Layout = { kind: 'textOnly' };
    expect(readLayout(broken)).toEqual(DEFAULT_LAYOUT);
    expect(writeLayout(broken, next)).toBe(false);
  });
});
