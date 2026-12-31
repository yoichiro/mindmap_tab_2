// Pure layout state, split ratio math, and localStorage persistence for the two panes.

export type LayoutPreset = 'focusMindmap' | 'focusText' | 'mindmapOnly' | 'textOnly';

export const LAYOUT_PRESETS: readonly LayoutPreset[] = [
  'focusMindmap',
  'focusText',
  'mindmapOnly',
  'textOnly',
];

export type Layout =
  | { kind: 'split'; ratio: number }
  | { kind: 'mindmapOnly' }
  | { kind: 'textOnly' };

export const MIN_RATIO = 0.15;
export const MAX_RATIO = 0.85;
export const MIN_PANE_PX = 160;
export const STEP_RATIO = 0.05;
export const PRESET_TOLERANCE = 0.005;
export const LAYOUT_KEY = 'layout';

const FOCUS_MINDMAP_RATIO = 1 / 3;
const FOCUS_TEXT_RATIO = 2 / 3;
const SPLIT_PREFIX = 'split:';
const SPLIT_VALUE_PATTERN = /^split:\d+(?:\.\d+)?$/;

export const DEFAULT_LAYOUT: Layout = { kind: 'split', ratio: FOCUS_MINDMAP_RATIO };

export function clampRatio(ratio: number, containerWidth?: number): number {
  if (!Number.isFinite(ratio)) return FOCUS_MINDMAP_RATIO;
  let min = MIN_RATIO;
  let max = MAX_RATIO;
  if (containerWidth !== undefined && Number.isFinite(containerWidth) && containerWidth > 0) {
    const minPxRatio = MIN_PANE_PX / containerWidth;
    if (minPxRatio <= 0.5) {
      min = Math.max(min, minPxRatio);
      max = Math.min(max, 1 - minPxRatio);
    }
  }
  return Math.max(min, Math.min(max, ratio));
}

export function presetLayout(preset: LayoutPreset): Layout {
  switch (preset) {
    case 'focusMindmap':
      return { kind: 'split', ratio: FOCUS_MINDMAP_RATIO };
    case 'focusText':
      return { kind: 'split', ratio: FOCUS_TEXT_RATIO };
    case 'mindmapOnly':
      return { kind: 'mindmapOnly' };
    case 'textOnly':
      return { kind: 'textOnly' };
  }
}

export function activePreset(layout: Layout): LayoutPreset | null {
  if (layout.kind === 'mindmapOnly') return 'mindmapOnly';
  if (layout.kind === 'textOnly') return 'textOnly';
  if (Math.abs(layout.ratio - FOCUS_MINDMAP_RATIO) <= PRESET_TOLERANCE) return 'focusMindmap';
  if (Math.abs(layout.ratio - FOCUS_TEXT_RATIO) <= PRESET_TOLERANCE) return 'focusText';
  return null;
}

export function layoutsEqual(a: Layout, b: Layout): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'split' && b.kind === 'split') {
    return Math.abs(a.ratio - b.ratio) < 1e-6;
  }
  return true;
}

export function ratioFromPointer(
  clientX: number,
  containerLeft: number,
  containerWidth: number,
  handleWidth: number
): number | null {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(containerLeft) ||
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(handleWidth)
  ) {
    return null;
  }
  const available = containerWidth - handleWidth;
  if (available <= 0) return null;
  const rawRatio = (clientX - containerLeft - handleWidth / 2) / available;
  return clampRatio(rawRatio, available);
}

export function stepRatio(ratio: number, delta: number, containerWidth?: number): number {
  return clampRatio(ratio + delta, containerWidth);
}

export function gridFractions(ratio: number): { editor: string; map: string } {
  const clamped = clampRatio(ratio);
  const editor = Number(clamped.toFixed(4));
  const map = Number((1 - editor).toFixed(4));
  return {
    editor: `${editor.toFixed(4)}fr`,
    map: `${map.toFixed(4)}fr`,
  };
}

export function readLayout(storage: Pick<Storage, 'getItem'>): Layout {
  let raw: string | null;
  try {
    raw = storage.getItem(LAYOUT_KEY);
  } catch {
    return DEFAULT_LAYOUT;
  }
  if (raw === 'mindmapOnly') return { kind: 'mindmapOnly' };
  if (raw === 'textOnly') return { kind: 'textOnly' };
  if (raw && SPLIT_VALUE_PATTERN.test(raw)) {
    const parsed = Number(raw.slice(SPLIT_PREFIX.length));
    if (Number.isFinite(parsed) && parsed >= MIN_RATIO && parsed <= MAX_RATIO) {
      return { kind: 'split', ratio: parsed };
    }
  }
  return DEFAULT_LAYOUT;
}

export function writeLayout(storage: Pick<Storage, 'setItem'>, layout: Layout): boolean {
  let value: string;
  if (layout.kind === 'mindmapOnly') {
    value = 'mindmapOnly';
  } else if (layout.kind === 'textOnly') {
    value = 'textOnly';
  } else {
    value = `${SPLIT_PREFIX}${clampRatio(layout.ratio).toFixed(4)}`;
  }
  try {
    storage.setItem(LAYOUT_KEY, value);
    return true;
  } catch {
    return false;
  }
}
