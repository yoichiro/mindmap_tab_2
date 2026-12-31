# Layout メニュー・ステータスバー切り替えボタン・ペイン境界ドラッグリサイズ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ヘッダーの `Layout` メニュー（4 プリセット）、ステータスバー右端の 4 切り替えボタン、および左右ペイン境界のドラッグ／キーボードリサイズを追加し、モードと任意比率を `localStorage` に永続化する。

**Architecture:** レイアウトの型・計算・`localStorage` 読み書きは `Settings` から独立させた純粋モジュール `src/layout/layout.ts` に置く。ドラッグ中の比率（`dragRatio`）は `AppView` 内のローカル state で管理して `useBrowserLayoutEffect` 経由の CSS 変数（`--mm-editor-fr` / `--mm-map-fr`）だけを更新し、確定時（`pointerup`・プリセット選択・キーボード確定・ダブルクリック）のみ `onLayoutChange` で `App` に通知して保存する。非表示ペインはアンマウントせず CSS `display: none` で隠し、`MindmapView` に `visible` prop を足して `Text only` 解除時のセンタリングを保証する。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server`）, CSS Modules, `window.localStorage`, Pointer Events API。

**Spec:** `docs/superpowers/specs/2026-12-31-layout-menu-design.md`

## Global Constraints

- 新しいランタイム依存を入れない。
- 色と形は `src/ui/tokens.ts` のみ。CSS Modules は `var(--mm-…)` 経由で参照する。
- UI 文言は英語オンリーで `src/app/messages.ts` に集約。
- `AppView` はすべて props で受け取る。
- ロジックはコンポーネントの外の純粋関数に置き、node でユニットテストする（DOM テスト環境は無い）。
- SSR 出力 HTML に `style=` 属性を出さない（MV3 CSP `style-src 'self'; font-src 'self'` を維持）。
- ドラッグ中の 60fps 更新で `parse(content, settings)` の再実行や `localStorage` への書き込みを走らせない。
- 非表示ペインをアンマウントしない（Undo 履歴・選択範囲・スクロール位置・`Text only` 中の PNG/JPEG 書き出しを保つ）。
- `localStorage` のキーは v3 新規の `layout`（値: `'mindmapOnly'` / `'textOnly'` / `'split:0.3333'` 形式の小数第 4 位）。既存 v2 設定キーやユーザーデータ構造（Firestore `users/{uid}/mindmaps`、`chrome.storage.local` の `contentMap`）および `manifest.json` には触れない。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）には触れず、ステージもしない。ステージは明示パスで行う。
- 各タスクの最後は `npm test && npm run type-check && npm run lint`（Task 3 では `npm run build` も）がエラー 0・新しい警告 0（既知の `no-console` 警告 23 件以下）であることを確認し、`feature/layout-menu` にコミットする。

## Review Focus

仕様が暗に含むが、放っておくと見落としやすい入力・状況。各行のテスト／確認は担当タスクに入れてある。

1. `window.localStorage` の取得・読み書きが例外を投げる環境 → 既定 `Focus on MindMap` で起動し、切り替えは画面に反映され、`Could not save layout` が表示される（Task 1 `readLayout` / `writeLayout` + 既存 `lazyStorage`）。
2. 極端に狭いコンテナ（`MIN_PANE_PX / availableWidth > 0.5`） → `clampRatio` が下限・上限を逆転させず `[0.15, 0.85]` に安全に収まる（Task 1）。
3. `Text only` 中にマップを開いてから `Focus on MindMap` / `MindMap only` に切り替えた → 図が幅 0 でセンタリング済みと誤認されず、中央ノードへセンタリングされる（Task 2 `visible` + Task 3 実機確認）。
4. `Text only` 中でも `<MindmapSvg>` は `width` / `height` 付きで存在し、PNG/JPEG 書き出しが動作する（Task 2 / Task 3）。
5. SSR HTML に `style=` 属性が出ないこと（Task 3 `AppView.test.tsx`）。
6. ステータスバーの `<span role="status">` に右端の 4 切り替えボタンが含まれないこと（Task 3 `AppView.test.tsx`）。

---

### Task 1: レイアウト状態・比率計算・永続化（`src/layout/layout.ts`）

**Files:**
- Create: `src/layout/layout.ts`
- Create: `src/layout/layout.test.ts`

**Interfaces:**
- Consumes: なし（純粋 TypeScript、標準 `Storage` の `Pick` のみ）
- Produces:
  - `export type LayoutPreset = 'focusMindmap' | 'focusText' | 'mindmapOnly' | 'textOnly'`
  - `export const LAYOUT_PRESETS: readonly LayoutPreset[] = ['focusMindmap', 'focusText', 'mindmapOnly', 'textOnly']`
  - `export type Layout = { kind: 'split'; ratio: number } | { kind: 'mindmapOnly' } | { kind: 'textOnly' }`
  - `export const MIN_RATIO = 0.15`
  - `export const MAX_RATIO = 0.85`
  - `export const MIN_PANE_PX = 160`
  - `export const STEP_RATIO = 0.05`
  - `export const PRESET_TOLERANCE = 0.005`
  - `export const DEFAULT_LAYOUT: Layout = { kind: 'split', ratio: 1 / 3 }`
  - `export const LAYOUT_KEY = 'layout'`
  - `export function clampRatio(ratio: number, containerWidth?: number): number`
  - `export function presetLayout(preset: LayoutPreset): Layout`
  - `export function activePreset(layout: Layout): LayoutPreset | null`
  - `export function layoutsEqual(a: Layout, b: Layout): boolean`
  - `export function ratioFromPointer(clientX: number, containerLeft: number, containerWidth: number, handleWidth: number): number | null`
  - `export function stepRatio(ratio: number, delta: number, containerWidth?: number): number`
  - `export function gridFractions(ratio: number): { editor: string; map: string }`
  - `export function readLayout(storage: Pick<Storage, 'getItem'>): Layout`
  - `export function writeLayout(storage: Pick<Storage, 'setItem'>, layout: Layout): boolean`

- [x] **Step 1: 失敗するテストを書く（`src/layout/layout.test.ts`）**

```ts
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
    expect(
      layoutsEqual({ kind: 'split', ratio: 0.5 }, { kind: 'split', ratio: 0.5 + 1e-7 })
    ).toBe(true);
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
```

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/layout/layout.test.ts`
Expected: FAIL（`./layout` が存在しない）

- [x] **Step 3: `src/layout/layout.ts` を実装する**

```ts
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
  if (a.kind !== 'split' || b.kind !== 'split') return true;
  return Math.abs(a.ratio - b.ratio) < 1e-6;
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
  return clampRatio((clientX - containerLeft - handleWidth / 2) / available, available);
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
  if (raw === null || !SPLIT_VALUE_PATTERN.test(raw)) return DEFAULT_LAYOUT;
  const parsed = Number(raw.slice(SPLIT_PREFIX.length));
  if (!Number.isFinite(parsed) || parsed < MIN_RATIO || parsed > MAX_RATIO) return DEFAULT_LAYOUT;
  return { kind: 'split', ratio: parsed };
}

/** Returns false when the layout could not be stored. */
export function writeLayout(storage: Pick<Storage, 'setItem'>, layout: Layout): boolean {
  const value =
    layout.kind === 'split'
      ? `${SPLIT_PREFIX}${clampRatio(layout.ratio).toFixed(4)}`
      : layout.kind;
  try {
    storage.setItem(LAYOUT_KEY, value);
    return true;
  } catch {
    return false;
  }
}
```

- [x] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新規警告 0）

- [x] **Step 5: コミットする**

```bash
git add src/layout/layout.ts src/layout/layout.test.ts
git commit -m "Add layout state, ratio calculations, and localStorage persistence"
```

---

### Task 2: `MindmapView` の表示状態ゲートと `Layout` 用文言（`MindmapView.tsx`, `messages.ts`）

**Files:**
- Modify: `src/mindmap/MindmapView.tsx`
- Modify: `src/mindmap/MindmapView.test.tsx`
- Modify: `src/mindmap/centering.test.ts`
- Modify: `src/app/messages.ts`
- Modify: `src/app/messages.test.ts`

**Interfaces:**
- Consumes: 既存 `createCenterer`（`src/mindmap/centering.ts`）
- Produces:
  - `MindmapViewProps.visible?: boolean`（既定 `true`）。`visible={false}` の間も `<MindmapSvg>` は描画し続け、`centerer.sync` に渡す `drawable` だけを `layout !== null && visible` にする。
  - `MSG` の新規 7 キー: `layoutMenu`, `layoutFocusMindmap`, `layoutFocusText`, `layoutMindmapOnly`, `layoutTextOnly`, `layoutResize`, `layoutSaveFailed`

- [x] **Step 1: 失敗するテストを書く（`centering.test.ts`, `MindmapView.test.tsx`, `messages.test.ts`）**

`src/mindmap/centering.test.ts` に追加:
```ts
  it('centres when a hidden frame becomes visible again', () => {
    const t = setup();
    t.sync({ drawable: false, viewKey: 'hidden-map' });
    expect(t.frame).toEqual({ scrollLeft: 0, scrollTop: 0 });
    t.sync({ drawable: true, viewKey: 'hidden-map' });
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });
```

`src/mindmap/MindmapView.test.tsx` に追加:
```tsx
  it('still renders the SVG while visible is false so image export works', () => {
    const out = renderToStaticMarkup(
      <MindmapView
        source={'Camp\n\tTent'}
        settings={DEFAULT_SETTINGS}
        measure={measure}
        visible={false}
      />
    );
    expect(out).toContain('<svg');
    expect(out).toContain('<title>Camp</title>');
  });
```

`src/app/messages.test.ts` の `expect(fixed).toEqual({ ... })` に次の 7 キーを追加:
```ts
      layoutMenu: 'Layout',
      layoutFocusMindmap: 'Focus on MindMap',
      layoutFocusText: 'Focus on Text',
      layoutMindmapOnly: 'MindMap only',
      layoutTextOnly: 'Text only',
      layoutResize: 'Resize editor and mindmap panes',
      layoutSaveFailed: 'Could not save layout',
```

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/mindmap/centering.test.ts src/mindmap/MindmapView.test.tsx src/app/messages.test.ts`
Expected: FAIL（`visible` prop の型エラーまたは `MSG` キー不足）

- [x] **Step 3: `src/mindmap/MindmapView.tsx` と `src/app/messages.ts` を実装する**

`src/mindmap/MindmapView.tsx`:
- `MindmapViewProps` に `/** False while the pane is hidden, so centering waits until it has a real size. */ visible?: boolean;` を追加。
- 引数の分割代入で `visible = true` を受け取る。
- `useBrowserLayoutEffect` 内の `drawable: layout !== null` を `drawable: layout !== null && visible` に変更。

`src/app/messages.ts` の末尾（`settingsSaveFailed` の後）に追加:
```ts
  layoutMenu: 'Layout',
  layoutFocusMindmap: 'Focus on MindMap',
  layoutFocusText: 'Focus on Text',
  layoutMindmapOnly: 'MindMap only',
  layoutTextOnly: 'Text only',
  layoutResize: 'Resize editor and mindmap panes',
  layoutSaveFailed: 'Could not save layout',
```

- [x] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新規警告 0）

- [x] **Step 5: コミットする**

```bash
git add src/mindmap/MindmapView.tsx src/mindmap/MindmapView.test.tsx src/mindmap/centering.test.ts src/app/messages.ts src/app/messages.test.ts
git commit -m "Add MindmapView visibility gating for centering and Layout menu messages"
```

---

### Task 3: `Layout` メニュー・ステータスバーボタン・ドラッグハンドルと配線（`AppView.tsx`, `AppView.module.css`, `App.tsx`, `AppSamples.tsx`, `CLAUDE.md`）

**Files:**
- Modify: `src/app/AppView.tsx`
- Modify: `src/app/AppView.module.css`
- Modify: `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/dev/AppSamples.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes:
  - Task 1: `Layout`, `LayoutPreset`, `LAYOUT_PRESETS`, `DEFAULT_LAYOUT`, `MIN_RATIO`, `MAX_RATIO`, `STEP_RATIO`, `activePreset`, `presetLayout`, `layoutsEqual`, `ratioFromPointer`, `stepRatio`, `gridFractions`, `clampRatio`, `readLayout`, `writeLayout`（`src/layout/layout.ts`）
  - Task 2: `MindmapViewProps.visible`, `MSG.layoutMenu`, `MSG.layoutFocusMindmap`, `MSG.layoutFocusText`, `MSG.layoutMindmapOnly`, `MSG.layoutTextOnly`, `MSG.layoutResize`, `MSG.layoutSaveFailed`
  - 既存: `lazyStorage`（`src/settings/settings.ts`）, `useBrowserLayoutEffect`（`src/ui/useBrowserLayoutEffect.ts`）, `Menu` / `MenuItem`（`src/ui/Menu.tsx`）
- Produces:
  - `AppViewProps.layout: Layout`
  - `AppViewProps.onLayoutChange: (layout: Layout) => void`

- [x] **Step 1: 失敗するテストを書く（`src/app/AppView.test.tsx`）**

`src/app/AppView.test.tsx` の調整:
1. `view` ヘルパーに `layout: Layout = DEFAULT_LAYOUT` 引数を追加し、`<AppView ... layout={layout} onLayoutChange={noop} />` を渡す。
2. `menu(out, index: 0 | 1 | 2 | 3 | 4)` に拡張:
   - `history` = `0`
   - `editMenu` = `1`
   - `layoutMenu` = `2`
   - `settingsMenu` = `3`
   - `session` = `4`
3. 既存の `expect(out).not.toContain('>Layout<');` を削除し、`settings menu` のメニュー順序テストを `['History', 'Edit', 'Layout', 'Settings', 'Session']` に更新。
4. 次のテストブロックを追加:

```tsx
describe('layout menu and status bar controls', () => {
  const checkedLayout = (layout: Layout) =>
    buttons(layoutMenu(view(initialState, DEFAULT_SETTINGS, layout)))
      .filter(button => button.includes('aria-checked="true"'))
      .map(button => button.replace(/<[^>]*>/g, ''));

  const layoutGroup = (out: string) =>
    /<div[^>]*role="group"[^>]*aria-label="Layout"[^>]*>[\s\S]*?<\/div>/.exec(footer(out))?.[0] ??
    '';

  const pressedButtons = (layout: Layout) =>
    buttons(layoutGroup(view(initialState, DEFAULT_SETTINGS, layout)))
      .filter(button => button.includes('aria-pressed="true"'))
      .map(button => /aria-label="([^"]+)"/.exec(button)?.[1]);

  it('orders the four enabled radio items in the Layout menu', () => {
    const out = layoutMenu(view(state(signedOut)));
    const items = buttons(out);
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item).toContain('role="menuitemradio"');
      expect(item).not.toContain('disabled');
    }
    expect(items.map(item => item.replace(/<[^>]*>/g, ''))).toEqual([
      'Focus on MindMap',
      'Focus on Text',
      'MindMap only',
      'Text only',
    ]);
  });

  it('checks the matching preset and clears marks on a custom ratio', () => {
    expect(checkedLayout({ kind: 'split', ratio: 1 / 3 })).toEqual(['Focus on MindMap']);
    expect(checkedLayout({ kind: 'split', ratio: 2 / 3 })).toEqual(['Focus on Text']);
    expect(checkedLayout({ kind: 'mindmapOnly' })).toEqual(['MindMap only']);
    expect(checkedLayout({ kind: 'textOnly' })).toEqual(['Text only']);
    expect(checkedLayout({ kind: 'split', ratio: 0.5 })).toEqual([]);
  });

  it('keeps role="status" on the status text without the layout buttons', () => {
    const out = footer(view(initialState));
    const statusRegion = /<span[^>]*role="status"[^>]*>[\s\S]*?<\/span>/.exec(out)?.[0] ?? '';
    expect(statusRegion).toContain('Getting things ready');
    expect(statusRegion).not.toContain('aria-pressed');
    expect(out).not.toMatch(/<footer[^>]*role="status"/);

    const group = layoutGroup(out);
    expect(buttons(group)).toHaveLength(4);
    expect(pressedButtons({ kind: 'split', ratio: 1 / 3 })).toEqual(['Focus on MindMap']);
    expect(pressedButtons({ kind: 'split', ratio: 2 / 3 })).toEqual(['Focus on Text']);
    expect(pressedButtons({ kind: 'mindmapOnly' })).toEqual(['MindMap only']);
    expect(pressedButtons({ kind: 'textOnly' })).toEqual(['Text only']);
    expect(pressedButtons({ kind: 'split', ratio: 0.5 })).toEqual([]);
  });

  it('renders a draggable separator only in split mode with aria-valuenow', () => {
    const splitOut = view(initialState, DEFAULT_SETTINGS, { kind: 'split', ratio: 0.4 });
    expect(splitOut).toContain('role="separator"');
    expect(splitOut).toContain('aria-orientation="vertical"');
    expect(splitOut).toContain('aria-label="Resize editor and mindmap panes"');
    expect(splitOut).toContain('aria-valuemin="15"');
    expect(splitOut).toContain('aria-valuemax="85"');
    expect(splitOut).toContain('aria-valuenow="40"');
    expect(splitOut).not.toContain('style=');

    const mapOnlyOut = view(initialState, DEFAULT_SETTINGS, { kind: 'mindmapOnly' });
    expect(mapOnlyOut).not.toContain('role="separator"');
    expect(mapOnlyOut).toContain('aria-hidden="true"');

    const textOnlyOut = view(initialState, DEFAULT_SETTINGS, { kind: 'textOnly' });
    expect(textOnlyOut).not.toContain('role="separator"');
  });

  it('passes visible=false to MindmapView only in textOnly mode', () => {
    mindmapViewProps.mockClear();
    view(initialState, DEFAULT_SETTINGS, { kind: 'textOnly' });
    expect(mindmapViewProps.mock.calls.at(-1)?.[0].visible).toBe(false);

    view(initialState, DEFAULT_SETTINGS, { kind: 'mindmapOnly' });
    expect(mindmapViewProps.mock.calls.at(-1)?.[0].visible).toBe(true);

    view(initialState, DEFAULT_SETTINGS, { kind: 'split', ratio: 0.5 });
    expect(mindmapViewProps.mock.calls.at(-1)?.[0].visible).toBe(true);
  });
});
```

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/AppView.test.tsx`
Expected: FAIL

- [x] **Step 3: 実装する**

1. `src/app/AppView.module.css`:
   - `.panes` を 3 列 Grid（`gap: 0`）に変更:
     ```css
     .panes {
       display: grid;
       flex: 1;
       grid-template-columns:
         minmax(0, var(--mm-editor-fr, 1fr))
         14px
         minmax(0, var(--mm-map-fr, 2fr));
       grid-template-rows: minmax(0, 1fr);
       gap: 0;
       min-height: 0;
       padding: 14px 14px 16px;
     }

     .panesSingle {
       grid-template-columns: minmax(0, 1fr);
     }

     .panesDragging {
       user-select: none;
       cursor: col-resize;
     }

     .hidden {
       display: none;
     }

     .resizer {
       display: flex;
       align-items: center;
       justify-content: center;
       min-width: 0;
       cursor: col-resize;
       touch-action: none;
       border-radius: var(--mm-radius-pill);
       outline: none;
     }

     .resizerGrip {
       width: 5px;
       height: 44px;
       border: var(--mm-line-control) solid transparent;
       border-radius: var(--mm-radius-pill);
       background: var(--mm-guide);
       transition:
         background-color 120ms ease,
         border-color 120ms ease,
         box-shadow 120ms ease;
     }

     .resizer:hover .resizerGrip,
     .resizer:focus-visible .resizerGrip,
     .resizerActive .resizerGrip {
       border-color: var(--mm-ink);
       background: var(--mm-yellow);
       box-shadow: var(--mm-shadow-control) var(--mm-shadow-control) 0 var(--mm-ink);
     }

     .resizer:focus-visible .resizerGrip {
       box-shadow:
         var(--mm-shadow-control) var(--mm-shadow-control) 0 var(--mm-ink),
         0 0 0 var(--mm-ring-focus) var(--mm-focus);
     }
     ```
   - `.status` 内のテキストと右端ボタン群のスタイル:
     ```css
     .statusText {
       display: flex;
       align-items: center;
       gap: 8px;
       min-width: 0;
       overflow: hidden;
       text-overflow: ellipsis;
     }

     .layoutButtons {
       display: flex;
       flex: none;
       align-items: center;
       gap: 4px;
       margin-left: auto;
     }

     .layoutButton {
       display: inline-flex;
       align-items: center;
       justify-content: center;
       width: 26px;
       height: 22px;
       padding: 0;
       border: var(--mm-line-control) solid var(--mm-ink);
       border-radius: var(--mm-radius-item);
       background: var(--mm-surface);
       color: var(--mm-ink);
       cursor: pointer;
     }

     .layoutButton:hover {
       background: var(--mm-hover);
     }

     .layoutButton[aria-pressed='true'] {
       background: var(--mm-yellow);
     }

     .layoutButton:focus-visible {
       outline: none;
       box-shadow: 0 0 0 var(--mm-ring-focus) var(--mm-focus);
     }
     ```
   - 注意: すべての色・角丸・影は `var(--mm-…)` トークンのみを使うこと。

2. `src/app/AppView.tsx`:
   - `AppViewProps` に `layout: Layout;` と `onLayoutChange: (layout: Layout) => void;` を追加。
   - `LAYOUT_LABELS: Record<LayoutPreset, string>` を定義:
     - `focusMindmap: MSG.layoutFocusMindmap`
     - `focusText: MSG.layoutFocusText`
     - `mindmapOnly: MSG.layoutMindmapOnly`
     - `textOnly: MSG.layoutTextOnly`
   - `LayoutItems({ active, onSelect })`: `LAYOUT_PRESETS.map(...)` で 4 つの `<MenuItem selected={active === preset} onSelect={() => onSelect(preset)}>` を返す。
   - `LayoutIcon({ preset })`: `width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"` のミニ分割インライン SVG（`currentColor` と `strokeWidth="1.5"`）。
     - `focusMindmap`: 外枠 `<rect>` + `x="6"` 縦線 + 右側強調塗り `<rect x="6.75" y="1.75" width="7.5" height="8.5" rx="1" fill="currentColor" opacity="0.35" />`
     - `focusText`: 外枠 `<rect>` + `x="10"` 縦線 + 左側強調塗り `<rect x="1.75" y="1.75" width="7.5" height="8.5" rx="1" fill="currentColor" opacity="0.35" />`
     - `mindmapOnly`: 外枠 `<rect>` + 右側風のノード丸 2〜3 点
     - `textOnly`: 外枠 `<rect>` + 左側風の横線 3 本
   - `LayoutButtons({ active, onSelect })`: `<div className={styles.layoutButtons} role="group" aria-label={MSG.layoutMenu}>` に 4 ボタン（`type="button"`, `aria-label`, `title`, `aria-pressed={active === preset}`）。
   - `AppView` 本体:
     - `const panesRef = useRef<HTMLDivElement>(null);`
     - `const [dragRatio, setDragRatio] = useState<number | null>(null);`
     - `const active = activePreset(layout);`
     - `const isSplit = layout.kind === 'split';`
     - `const effectiveRatio = isSplit ? (dragRatio ?? layout.ratio) : DEFAULT_LAYOUT.ratio;`
     - `useEffect(() => { if (!isSplit) setDragRatio(null); }, [isSplit]);`
     - `useBrowserLayoutEffect(() => { const el = panesRef.current; if (!el || !isSplit) return; const { editor: edFr, map: mapFr } = gridFractions(effectiveRatio); el.style.setProperty('--mm-editor-fr', edFr); el.style.setProperty('--mm-map-fr', mapFr); }, [isSplit, effectiveRatio]);`
     - `handlePointerDown` / `handlePointerMove` / `handlePointerUp` / `handlePointerCancel`:
       - `handlePointerDown`: `event.button !== 0` なら return。`event.currentTarget.setPointerCapture(event.pointerId)` を呼び、現在比率で `setDragRatio` を開始（`ratio` 変化なしでもアクティブ表現を付けるため `dragRatio` に `layout.ratio` を入れてよい）。
       - `handlePointerMove`: `dragRatio === null` または `!panesRef.current` なら return。`const rect = panesRef.current.getBoundingClientRect(); const next = ratioFromPointer(event.clientX, rect.left, rect.width, event.currentTarget.getBoundingClientRect().width); if (next !== null) setDragRatio(next);`
       - `handlePointerUp`: `dragRatio === null` なら return。`const final = dragRatio; setDragRatio(null); onLayoutChange({ kind: 'split', ratio: final });`
       - `handlePointerCancel`: `setDragRatio(null);`
     - `handleResizerKeyDown`:
       - `availableWidth` は `panesRef.current` の幅 − ハンドル幅（取れなければ `undefined`）。
       - `ArrowLeft`: `preventDefault()`, `onLayoutChange({ kind: 'split', ratio: stepRatio(effectiveRatio, -STEP_RATIO, availableWidth) })`
       - `ArrowRight`: `preventDefault()`, `onLayoutChange({ kind: 'split', ratio: stepRatio(effectiveRatio, STEP_RATIO, availableWidth) })`
       - `Home`: `preventDefault()`, `onLayoutChange({ kind: 'split', ratio: clampRatio(MIN_RATIO, availableWidth) })`
       - `End`: `preventDefault()`, `onLayoutChange({ kind: 'split', ratio: clampRatio(MAX_RATIO, availableWidth) })`
       - `Enter`: `preventDefault()`, `onLayoutChange(presetLayout('focusMindmap'))`
     - ヘッダーの `Edit` と `Settings` の間に `<Menu label={MSG.layoutMenu}><LayoutItems active={active} onSelect={preset => onLayoutChange(presetLayout(preset))} /></Menu>` を追加。
     - `<div ref={panesRef} className={...}>`:
       - 左 `<Card className={layout.kind === 'mindmapOnly' ? `${styles.pane} ${styles.hidden}` : styles.pane} aria-hidden={layout.kind === 'mindmapOnly' || undefined}>`
       - `isSplit` のときだけ `<div role="separator" aria-orientation="vertical" aria-label={MSG.layoutResize} tabIndex={0} aria-valuemin={Math.round(MIN_RATIO * 100)} aria-valuemax={Math.round(MAX_RATIO * 100)} aria-valuenow={Math.round(effectiveRatio * 100)} className={...} onPointerDown={...} onPointerMove={...} onPointerUp={...} onPointerCancel={...} onDoubleClick={() => onLayoutChange(presetLayout('focusMindmap'))} onKeyDown={...}><span className={styles.resizerGrip} aria-hidden="true" /></div>`
       - 右 `<Card className={layout.kind === 'textOnly' ? `${styles.pane} ${styles.hidden}` : styles.pane} aria-hidden={layout.kind === 'textOnly' || undefined}>` 内の `<MindmapView ... visible={layout.kind !== 'textOnly'} />`
     - `<footer className={styles.status}>`:
       - `<span role="status" className={styles.statusText}>{status.busy ? <LoadingDots size="small" /> : <Face kind="status" size={16} />}{status.text}</span>`
       - `<LayoutButtons active={active} onSelect={preset => onLayoutChange(presetLayout(preset))} />`
     - 注意: SSR HTML には `style=` 属性を一切出さないこと。

3. `src/app/App.tsx`:
   - `const [layout, setLayout] = useState(() => readLayout(storage));`
   - `<AppView ... layout={layout} onLayoutChange={next => { if (layoutsEqual(layout, next)) return; const saved = writeLayout(storage, next); setLayout(next); if (!saved) dispatch({ type: 'statusNotified', text: MSG.layoutSaveFailed }); }} />`

4. `src/dev/AppSamples.tsx`:
   - `const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);`
   - `<AppView ... layout={layout} onLayoutChange={setLayout} />`

5. `CLAUDE.md`:
   - Design spec / Plan の行に `docs/superpowers/specs/2026-12-31-layout-menu-design.md` と `docs/superpowers/plans/2026-12-31-layout-menu.md` を追記。
   - Layout of `src/` に ``- `layout/` — pane layout state, split ratio math, and `localStorage` persistence`` を追記。
   - `Existing user data` に 1 行追加: ``- Pane layout is stored in `localStorage` under the v3 `layout` key (`'split:<ratio>'`, `'mindmapOnly'`, or `'textOnly'`).``

- [x] **Step 4: 最終チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build
```
Expected: 全テスト PASS、type-check / lint / build すべてエラー 0、新規警告 0（`no-console` 23 件以下）。

- [x] **Step 5: ブラウザと実機 `chrome-extension://` で確認する**

- プレビューページ（`npm run ui`）:
  - `Layout` メニューとステータスバー 4 ボタンが連動して選択印が動くこと。
  - 境界ハンドルをドラッグして任意比率になり、メニュー／ボタンの選択印がすべて外れること。ドラッグ中にテキスト選択が誤爆しないこと。
  - ダブルクリック / `Enter` で `1:2`（`Focus on MindMap`）に戻ること。`ArrowLeft` / `ArrowRight` / `Home` / `End` が効くこと。
  - `MindMap only` / `Text only` を行き来してもエディタの内容・Undo 履歴が消えないこと。
  - コンソールエラー 0。
- 実機 `dist/`（Playwright Chromium で `chrome-extension://` 読み込み）:
  - プリセット切り替えと任意比率ドラッグが `localStorage.layout` に保存され、再読み込み後に復元されること。
  - `Text only` のままマップを開いて保存・再読み込み → `Focus on MindMap` / `MindMap only` に切り替えたとき図が中央ノードへセンタリングされること。
  - `Text only` 中に `Edit > Export as PNG` がエラーなく成功すること（可能なら確認）。
  - コンソールエラー 0、ページエラー 0。
- 起動したサーバーは必ず止める。

- [x] **Step 6: コミットする**

```bash
git add src/app/AppView.tsx src/app/AppView.module.css src/app/AppView.test.tsx src/app/App.tsx src/dev/AppSamples.tsx CLAUDE.md
git commit -m "Add Layout menu, status bar buttons, and draggable pane resizing"
```
