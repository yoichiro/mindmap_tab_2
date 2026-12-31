# 「ステッカー」UI の土台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MUI / jQuery + jCanvas / 簡易パーサーをやめ、自作の部品・自作のエディタ・SVG の図・オリジナル互換の読み取りで、全機能を後から足せる骨組みを作る（動く機能は今と同じ）。

**Architecture:** 純粋なロジック（読み取り、配置、エディタの文字列操作、状態の遷移、データの整形、設定）を DOM に触らない関数として先に作り、Vitest で固める。その上に、見た目だけの React コンポーネント（部品、エディタ、図、`AppView`）を載せ、最後に Firebase とつなぐ `App` で差し替える。色と形の定義は `src/ui/tokens.ts` の 1 か所に置き、CSS へは起動時にカスタムプロパティとして流し、SVG へは属性として直接渡す。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server` で描画結果を文字列として検査）, CSS Modules, Firebase Web SDK 10, `@fontsource/zen-maru-gothic`。

**Spec:** `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`（必ず併読。見た目の数値はモックアップ `.superpowers/brainstorm/927187-1798672029/content/shell-b-v2.html` と `screens-b-v2.html` から拾う）

## Global Constraints

- 実行時の依存は `react`, `react-dom`, `firebase`, `@fontsource/zen-maru-gothic` だけ。UI・CSS・アイコン・エディタのライブラリを入れない。
- 外部サイトからフォント・CSS・スクリプトを読み込まない。
- スタイルは CSS Modules（`*.module.css`）。値は `var(--mm-…)` で `tokens.ts` 由来のものを使い、色や線の太さを CSS に直書きしない。
- 図の SVG は `className` に頼らず、色・線・フォントを属性で持つ。
- メニューの名前は英語（`History`, `Session`）。それ以外の文言は日本語で、仕様書の表の文字列を一字一句そのまま使う。
- コード中のコメントは英語。
- 各タスクの最後は「チェックポイント」（`npm test`、`npm run type-check`、`npm run lint` がエラー無し）。通ったら、トピックブランチ `feature/sticker-ui-foundation` にそのタスクの変更を 1 行の英語メッセージでコミットする。`main` にはコミットせず、push もしない。
- 次のファイルは読まない・触らない: `mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`。
- `../mindmap_tab` は参照のみ。書き換えない。
- 押しても何も起きないボタンやメニュー項目を画面に出さない。
- 振る舞いごとに、テストを先に書き、失敗を確かめてから実装する。

## Review Focus

仕様が明示していないが、使う人が踏みそうな入力。それぞれ、担当タスクにテストを入れてある。

1. **Windows の改行（`\r\n`）を含むテキストを貼り付けた** → 行末の `\r` が空でない行や空のノードを作らず、`\n` だけのときと同じ木になる（Task 1）。
2. **一覧の読み込み中にログアウトした・もう一度読み込んだ** → 古い読み込みの結果で一覧や状態が上書きされない（Task 6）。
3. **Firestore のドキュメントに `content` が無い、文字列でない** → 落ちずに空の本文として扱い、名前は「Untitled」（Task 4）。
4. **リンクの URL が `JavaScript:alert(1)`、前後に空白、大文字の `HTTPS://`** → `http` / `https` だけがリンクになり、それ以外は普通の文字（Task 2）。
5. **記号だけで中身が空になるノード（`****` など）や、`localStorage` が読めない環境** → 図は幅ゼロの文字で落ちずに描け、設定は既定値になる（Task 2、Task 4）。

## File Structure

```
vitest.config.ts                      新規  node 環境、src/**/*.test.{ts,tsx}
preview/index.html                    新規  開発用の確認ページ（配布物に含めない）
icons/icon.svg, icon{16,32,48,128}.png  差し替え
src/
  ui/
    tokens.ts                         色と形の唯一の定義、applyTokens()
    Button.tsx TextField.tsx Card.tsx AlertBanner.tsx
    Menu.tsx menuKeys.ts Dialog.tsx LoadingDots.tsx Face.tsx   各 *.module.css つき
  mindmap/
    node.ts token.ts                  既存（node.ts に読み取り口を追加）
    parser.ts                         オリジナル parser.js の移植
    layout.ts                         配置（純粋な関数）
    MindmapSvg.tsx                    配置結果 → <svg>（純粋）
    measure.ts                        canvas での計測、フォント読み込み
    MindmapView.tsx                   読み取り→配置→描画、スクロールとドラッグ、空の表示
  editor/
    textOps.ts                        Tab / Shift+Tab / Enter の文字列操作、位置の変換
    Editor.tsx                        <textarea> + 飾り、EditorHandle
  data/
    mindmap.ts                        Mindmap 型、toMillis, sortByCreatedDesc, mindmapName
    store.ts                          MindmapStore インターフェース
    firestoreStore.ts                 Firestore 版
  settings/settings.ts                localStorage から設定を読む
  app/
    messages.ts authErrors.ts formatDate.ts appState.ts
    AppView.tsx                       見た目だけ（props で全状態を受け取る）
    App.tsx main.tsx index.html app.css
  contexts/AuthContext.tsx            変更（確認中も children を描く）
  firebase/config.ts auth.ts          変更（Realtime Database の初期化を削除）
  dev/Preview.tsx                     確認ページの中身
削除: src/mindmap/mindmap.ts, MindmapCanvas.tsx, bounds.ts, src/types/jcanvas.d.ts, src/firebase/database.ts
```

---

### Task 1: テストの土台と読み取り（parser）

**Files:**
- Create: `vitest.config.ts`, `src/mindmap/parser.ts`, `src/mindmap/parser.test.ts`
- Modify: `package.json`（`vitest@^2` を devDependencies に、scripts に `"test": "vitest run"`）, `src/mindmap/node.ts`

**Interfaces:**
- Consumes: 既存 `Node`（`new Node(source, position)`, `add(text, position, callback)`, `children`, `text`, `tokens`, `position`）
- Produces:
  - `Node` に `get parent(): Node | null` と `get source(): string`（前後の空白を除いた元の文字列）
  - `indentLevel(line: string): number`
  - `bodyStart(line: string): number` — 行頭から続くタブと空白の個数
  - `parse(source: string, options?: { filterStrikeThrough?: boolean }): Node | null`

移植元は `../mindmap_tab/app/scripts/parser.js`。挙動はそれに合わせ、仕様書 7.2 に書かれた 3 点だけ変える（先頭の空行、文字位置、`\r`）。

- [x] **Step 1: `vitest.config.ts` を作り `npm install -D vitest@^2`。`npm test` が「テストなし」で終わることを確認**

`environment: 'node'`, `include: ['src/**/*.test.{ts,tsx}']`, プラグインは `@vitejs/plugin-react` のみ。

- [x] **Step 2: 失敗するテストを書く（`src/mindmap/parser.test.ts`）**

木を `[text, [children…]]` に直す補助 `shape(node)` をテスト内に置く。

```ts
it('counts a tab or four spaces as one level', () => {
  expect(indentLevel('\t\tx')).toBe(2);
  expect(indentLevel('        x')).toBe(2);
  expect(indentLevel('   x')).toBe(0);
  expect(indentLevel('\t    x')).toBe(2);
  expect(indentLevel('  \tx')).toBe(0); // a tab after stray spaces stops counting
});
it('builds a tree from tab and space indentation', () => {
  expect(shape(parse('a\n\tb\n\t\tc\n    d')!)).toEqual(['a', [['b', [['c', []]]], ['d', []]]]);
});
it('returns to an ancestor when the indent decreases by several levels', () => {
  expect(shape(parse('a\n\tb\n\t\tc\n\t\t\td\n\te')!)).toEqual(['a', [['b', [['c', [['d', []]]]]], ['e', []]]]);
});
it('ignores a line that is two or more levels deeper than the previous one', () => {
  expect(shape(parse('a\n\t\t\tx\n\tb')!)).toEqual(['a', [['b', []]]]);
});
it('returns null when the first non-empty line is indented', () => {
  expect(parse('\ta\nb')).toBeNull();
});
it('returns null when a second level-0 line appears', () => {
  expect(parse('a\nb')).toBeNull();
});
it('returns null for empty or whitespace-only text', () => {
  expect(parse('')).toBeNull();
  expect(parse(' \n\t\n')).toBeNull();
});
it('uses the first non-empty line as the root even after blank lines', () => {
  expect(shape(parse('\n\na\n\tb')!)).toEqual(['a', [['b', []]]]);
});
it('records where each line body starts', () => {
  const root = parse('ab\n\tcd\n    ef')!;
  expect(root.position).toBe(0);
  expect(root.children[0].position).toBe(4);  // 'ab\n' + one tab
  expect(root.children[1].position).toBe(11); // 'ab\n\tcd\n' + four spaces
});
it('skips lines that are entirely struck through when the filter is on', () => {
  expect(shape(parse('a\n\t~~b~~\n\tc ~~d~~', { filterStrikeThrough: true })!)).toEqual(['a', [['c d', []]]]);
  expect(parse('~~a~~\n\tb', { filterStrikeThrough: true })).toBeNull();
  expect(shape(parse('a\n\t~~b~~')!)).toEqual(['a', [['b', []]]]);
});
it('treats CRLF like LF', () => {
  expect(shape(parse('a\r\n\tb\r\n\r\n\tc\r\n')!)).toEqual(['a', [['b', []], ['c', []]]]);
});
it('exposes parent and source on nodes', () => {
  const root = parse('a\n\t**b**')!;
  expect(root.children[0].parent).toBe(root);
  expect(root.parent).toBeNull();
  expect(root.children[0].source).toBe('**b**');
});
```

- [x] **Step 3: `npm test` で失敗を確認**（`parser.ts` が無い）

- [x] **Step 4: `node.ts` に `parent` / `source` の読み取り口を足し、`parser.ts` を実装**

決めごと: 行は `\n` で分け、各行の末尾の `\r` は捨てる。文字位置の計算は元の行の長さ（`\r` を含む）+ 1 を積む。「空でない」の判定と取り消し線の判定（`/^~~[^~]+~~$/`）は、行からタブと空白をすべて除いた文字列で行う。同じ段 → 前のノードの親に追加、浅い段 → その分だけ親をたどって追加（親が無ければ `null` を返す）、ちょうど 1 段深い → 前のノードの子、2 段以上深い → 無視。

- [x] **Step 5: チェックポイント** — `npm test`（全部 PASS）、`npm run type-check`、`npm run lint`

---

### Task 2: 配置（layout）

**Files:**
- Create: `src/mindmap/layout.ts`, `src/mindmap/layout.test.ts`

**Interfaces:**
- Consumes: `Node`, `parse`（テストで木を作るのに使う）
- Produces:

```ts
export type WingMode = 'both' | 'left' | 'right';
export interface LayoutSettings { fontSize: number; wingMode: WingMode; lineColorMode: boolean }
export type MeasureText = (text: string, fontSizePx: number, bold: boolean) => number;
export interface LaidOutSegment { text: string; x: number; width: number; bold: boolean; strike: boolean; href: string | null } // x is relative to the node's left edge
export interface LaidOutNode {
  id: number; level: number; side: 'center' | 'left' | 'right';
  x: number; y: number; width: number; height: number;   // top-left corner and box size
  fontSize: number; branch: number | null;                // index of the level-1 ancestor among root.children; null for the center
  position: number; allStrike: boolean; segments: LaidOutSegment[];
}
export interface LaidOutLink { x1: number; y1: number; x2: number; y2: number; branch: number } // parent side → child side
export interface MindmapLayout { width: number; height: number; nodes: LaidOutNode[]; links: LaidOutLink[] }
export const CANVAS_PADDING = 16;
export function safeHref(url: string | null): string | null;
export function layoutMindmap(root: Node, measure: MeasureText, settings: LayoutSettings): MindmapLayout;
```

寸法は `k = fontSize / 13` に比例（`Math.round`）: ノードの高さ `28k`、行の間隔 `44k`、親子の間隔 `26k`、左右の余白 計 `24k`、中央ノードは文字 `14.5k`・高さ `38k`・余白 計 `34k`。中央ノードの文字はすべて太字として測る。`nodes` は木を前順にたどった順で、`id` はその通し番号。

- [x] **Step 1: 失敗するテストを書く**

テスト用の計測は `const m: MeasureText = (t, size) => t.length * size;`、既定の設定は `{ fontSize: 13, wingMode: 'both', lineColorMode: false }`。補助 `byText(layout, 'b')` でノードを引く。

```ts
it('lays out a lone root without throwing', () => {
  const l = layoutMindmap(parse('ab')!, m, s);
  expect(l.nodes).toHaveLength(1);
  expect(l.nodes[0]).toMatchObject({ side: 'center', height: 38, width: 2 * 14.5 + 34, x: 16, y: 16, branch: null });
  expect(l).toMatchObject({ width: 2 * 14.5 + 34 + 32, height: 38 + 32, links: [] });
});
it('puts a single child on the left', () => {
  expect(byText(layoutMindmap(parse('a\n\tb')!, m, s), 'b').side).toBe('left');
});
it('splits children where the leaf counts balance best, keeping order', () => {
  const l = layoutMindmap(parse('r\n\ta\n\t\ta1\n\t\ta2\n\t\ta3\n\tb\n\tc\n\td')!, m, s);
  expect(['a', 'b', 'c', 'd'].map(t => byText(l, t).side)).toEqual(['left', 'right', 'right', 'right']);
});
it('honours left-only and right-only modes', () => {
  const src = 'r\n\ta\n\tb';
  expect(layoutMindmap(parse(src)!, m, { ...s, wingMode: 'left' }).nodes.slice(1).every(n => n.side === 'left')).toBe(true);
  expect(layoutMindmap(parse(src)!, m, { ...s, wingMode: 'right' }).nodes.slice(1).every(n => n.side === 'right')).toBe(true);
});
it('spaces rows by 44 and keeps a 26 gap between parent and child', () => {
  const l = layoutMindmap(parse('r\n\ta\n\t\tx\n\t\ty')!, m, { ...s, wingMode: 'right' });
  const [a, x, y] = ['a', 'x', 'y'].map(t => byText(l, t));
  expect(y.y - x.y).toBe(44);
  expect(a.y + a.height / 2).toBe((x.y + x.height / 2 + y.y + y.height / 2) / 2); // parent centred on its leaves
  expect(x.x - (a.x + a.width)).toBe(26);
  expect(x.x).toBe(y.x);                                                           // near edges aligned
  expect(a.height).toBe(28);
  expect(a.width).toBe(13 + 24);
});
it('mirrors the gap on the left side', () => {
  const l = layoutMindmap(parse('r\n\ta\n\t\tx')!, m, { ...s, wingMode: 'left' });
  const [r, a, x] = ['r', 'a', 'x'].map(t => byText(l, t));
  expect(r.x - (a.x + a.width)).toBe(26);
  expect(a.x - (x.x + x.width)).toBe(26);
});
it('never overlaps boxes and contains them all with padding', () => {
  const l = layoutMindmap(parse('root\n\ta\n\t\tb\n\t\tc\n\td\n\t\te\n\t\t\tf\n\t\t\tg\n\th')!, m, s);
  // every pair of nodes: rectangles do not intersect
  // every node: x >= 16, y >= 16, x + width <= l.width - 16, y + height <= l.height - 16
});
it('centres the shorter side vertically', () => {
  const l = layoutMindmap(parse('r\n\ta\n\t\ta1\n\t\ta2\n\t\ta3\n\tb')!, m, s); // left has 3 leaves, right 1
  const [r, b] = ['r', 'b'].map(t => byText(l, t));
  expect(b.y + b.height / 2).toBe(r.y + r.height / 2);
});
it('links run from the parent side centre to the child side centre', () => {
  const l = layoutMindmap(parse('r\n\ta')!, m, { ...s, wingMode: 'right' });
  const [r, a] = ['r', 'a'].map(t => byText(l, t));
  expect(l.links).toEqual([{ x1: r.x + r.width, y1: r.y + r.height / 2, x2: a.x, y2: a.y + a.height / 2, branch: 0 }]);
});
it('assigns branch indexes by level-1 order', () => {
  const l = layoutMindmap(parse('r\n\ta\n\t\tx\n\tb')!, m, s);
  expect(['a', 'x', 'b'].map(t => byText(l, t).branch)).toEqual([0, 0, 1]);
});
it('scales with the font size', () => {
  const l = layoutMindmap(parse('r\n\ta')!, m, { ...s, fontSize: 26 });
  expect(byText(l, 'a')).toMatchObject({ height: 56, fontSize: 26 });
  expect(byText(l, 'r').height).toBe(76);
});
it('splits mixed formatting into segments and measures bold as bold', () => {
  const calls: boolean[] = [];
  const mm: MeasureText = (t, size, bold) => { calls.push(bold); return t.length * size; };
  const n = byText(layoutMindmap(parse('r\n\tbuy **milk** and [bread](https://example.com)')!, mm, s), 'buy milk and bread');
  expect(n.segments.map(g => [g.text, g.bold, g.href])).toEqual([
    ['buy ', false, null], ['milk', true, null], [' and ', false, null], ['bread', false, 'https://example.com'],
  ]);
  expect(n.segments[1].x).toBe(12 + 4 * 13); // left padding 12 + width of 'buy '
  expect(n.allStrike).toBe(false);
});
it('marks a node as fully struck only when every segment is struck', () => {
  const l = layoutMindmap(parse('r\n\t~~a~~\n\tb ~~c~~')!, m, s);
  expect(byText(l, 'a').allStrike).toBe(true);
  expect(byText(l, 'b c').allStrike).toBe(false);
});
it('lays out a node whose text is empty', () => {
  const l = layoutMindmap(parse('r\n\t****')!, m, s); // Node keeps '****' as text or yields nothing; either way no throw
  expect(l.nodes).toHaveLength(2);
  expect(l.nodes[1].width).toBeGreaterThanOrEqual(24);
});
it('accepts only http and https links', () => {
  expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
  expect(safeHref('  HTTPS://Example.com ')).toBe('HTTPS://Example.com');
  expect(safeHref('http://x')).toBe('http://x');
  expect(safeHref('JavaScript:alert(1)')).toBeNull();
  expect(safeHref('data:text/html,x')).toBeNull();
  expect(safeHref('//example.com')).toBeNull();
  expect(safeHref('example.com')).toBeNull();
  expect(safeHref(null)).toBeNull();
});
```

- [x] **Step 2: `npm test` で失敗を確認**

- [x] **Step 3: `layout.ts` を実装**

左右の分け方（`both`）は現行 `src/mindmap/mindmap.ts` の `_getDivideIndex` と同じ: 子ごとの葉の数を並べ、`index = 0 … n-2` について「前半の合計と後半の合計の差」が最小になる最初の `index` を選び、`children.slice(0, index + 1)` を左にする。子が 0〜1 個のときは全部が左。縦は、片側の高さ = 葉の数 × 行の間隔。全体の高さ = `max(左, 右, 中央ノードの高さ) + 2 × CANVAS_PADDING`。低い側は差の半分だけ下げる。ノードの縦位置は、自分の子孫の葉が占める帯の中央。横は中央ノードから外へ順に置き、最後に全体を右へずらして最小の `x` を `CANVAS_PADDING` にする。`safeHref` は前後の空白を除き、`/^https?:\/\//i` に合うものだけ返す。トークンの `url` が `safeHref` で `null` になるものは `href: null` の普通の文字にする。

- [x] **Step 4: チェックポイント**

---

### Task 3: 色と形の定義、SVG の図（MindmapSvg）

**Files:**
- Create: `src/ui/tokens.ts`, `src/ui/tokens.test.ts`, `src/mindmap/MindmapSvg.tsx`, `src/mindmap/MindmapSvg.test.tsx`

**Interfaces:**
- Consumes: `MindmapLayout`, `layoutMindmap`, `parse`
- Produces:

```ts
// tokens.ts — values copied from spec section 5
export const colors = { ink: '#2D2A32', bg: '#FFFBEF', surface: '#FFFFFF', yellow: '#FFD84D', blue: '#4D96FF', green: '#6BCB77',
  red: '#FF7B7B', purple: '#C79BFF', link: '#2F6FE0', mutedLine: '#B9B5AE', mutedText: '#A9A59E', alertBg: '#FFE1E1',
  hover: '#F3EEDD', activeLine: '#FFF3BF', guide: '#D9D2BD', focus: '#BFD9FF', dots: '#E9E2CF', shade: 'rgba(45,42,50,.42)' } as const;
export const BRANCH_COLORS = [colors.green, colors.red, colors.blue, colors.purple] as const;
export const FONT_FAMILY = "'Zen Maru Gothic', 'Yu Gothic UI', 'Meiryo', sans-serif";
export const shape = { lineCard: 2.5, lineControl: 2, shadowCard: 4, shadowControl: 2, shadowNode: 3,
  radiusCard: 16, radiusField: 12, radiusItem: 10, radiusNode: 10 } as const;
export function cssVariables(): Record<string, string>;   // { '--mm-ink': '#2D2A32', '--mm-line-card': '2.5px', '--mm-font': FONT_FAMILY, … } kebab-cased keys
export function applyTokens(element: HTMLElement): void;  // element.style.setProperty for each entry
// MindmapSvg.tsx
export interface MindmapSvgProps { layout: MindmapLayout; title: string; lineColorMode: boolean; onNodeClick?: (position: number) => void }
export function MindmapSvg(props: MindmapSvgProps): JSX.Element;
```

- [x] **Step 1: 失敗するテストを書く**

`tokens.test.ts`: `cssVariables()['--mm-ink']` が `'#2D2A32'`、`['--mm-active-line']` が `'#FFF3BF'`、`['--mm-line-card']` が `'2.5px'`、`['--mm-radius-card']` が `'16px'`。

`MindmapSvg.test.tsx` は `renderToStaticMarkup` の結果の文字列を調べる。補助 `svg(source, extra?)` が `layoutMindmap(parse(source)!, m, {fontSize: 13, wingMode: 'both', lineColorMode: false})` を描く。

```tsx
it('sizes the svg to the layout and names it', () => {
  const html = svg('r\n\ta');
  expect(html).toMatch(/<svg[^>]* width="\d+(\.\d+)?"[^>]* height="\d+(\.\d+)?"/);
  expect(html).toContain('<title>r</title>');
  expect(html).not.toContain('role="img"');
  expect(html).not.toContain('class=');
});
it('paints the centre yellow, level-1 nodes by branch colour and deeper nodes white', () => {
  const html = svg('r\n\ta\n\t\tx\n\tb');
  expect(html).toContain('fill="#FFD84D"');
  expect(html).toContain('fill="#6BCB77"'); // branch 0
  expect(html).toContain('fill="#FF7B7B"'); // branch 1
  expect(html).toContain('fill="#FFFFFF"');
});
it('draws links in ink, or in the branch colour when line colour mode is on', () => {
  expect(svg('r\n\ta')).toMatch(/<path[^>]* stroke="#2D2A32"[^>]* stroke-width="2.5"/);
  expect(svg('r\n\ta', { lineColorMode: true })).toMatch(/<path[^>]* stroke="#6BCB77"/);
});
it('renders links only for http(s) urls, opening in a new tab', () => {
  const html = svg('r\n\t[ok](https://example.com) [bad](javascript:alert(1))');
  expect(html).toContain('href="https://example.com"');
  expect(html).toContain('target="_blank"');
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).not.toContain('javascript:');
  expect(html).toContain('bad');
});
it('mutes the box only when the whole node is struck through', () => {
  expect(svg('r\n\t~~a~~')).toContain('stroke="#B9B5AE"');
  expect(svg('r\n\tb ~~c~~')).not.toContain('stroke="#B9B5AE"');
  expect(svg('r\n\tb ~~c~~')).toContain('text-decoration="line-through"');
});
it('puts a yellow marker behind bold text', () => {
  const html = svg('r\n\t**a**');
  expect(html).toContain('font-weight="700"');
  expect(html.match(/fill="#FFD84D"/g)!.length).toBeGreaterThanOrEqual(2); // centre box + marker
});
```

- [x] **Step 2: 失敗を確認 → `tokens.ts` と `MindmapSvg.tsx` を実装**

描く順: 線（背面）→ 各ノードの影（`shadowNode` だけ右下にずらした同じ形、ink か `mutedLine`）→ 箱（`rx = radiusNode × fontSize / 13`、線 2.5）→ 太字のマーカー（文字の下半分の高さ、角丸）→ 文字。文字は `<text>` をセグメントごとに置き、`dominant-baseline="central"`、`font-family={FONT_FAMILY}`、通常 500・太字 700。線は 3 次ベジェ `M x1 y1 C mx y1 mx y2 x2 y2`（`mx` は両端の中間）、`stroke-linecap="round"`、`fill="none"`。リンクは `<a href target rel>` で囲んだ `<text>`（`fill = link`、`text-decoration="underline"`）。`onNodeClick` はリンク以外の箱と文字のクリックで `position` を渡す。

- [x] **Step 3: チェックポイント**

---

### Task 4: 設定とデータの口

**Files:**
- Create: `src/settings/settings.ts`, `src/settings/settings.test.ts`, `src/data/mindmap.ts`, `src/data/mindmap.test.ts`, `src/data/store.ts`, `src/data/firestoreStore.ts`
- Modify: `src/firebase/config.ts`（`getDatabase` と `databaseURL` 以外はそのまま。`database` の export を削除）
- Delete: `src/firebase/database.ts`（Task 10 で `App.tsx` を差し替えるまで import が残るので、**このタスクでは消さず Task 10 で消す**）

**Interfaces:**
- Produces:

```ts
// settings.ts
export interface Settings { fontSize: number; wingMode: WingMode; lineColorMode: boolean; filterStrikeThrough: boolean }
export const FONT_SIZES = [10, 12, 14, 16, 18, 24, 36] as const;
export const DEFAULT_SETTINGS: Settings; // { fontSize: 14, wingMode: 'both', lineColorMode: false, filterStrikeThrough: false }
export function readSettings(storage: Pick<Storage, 'getItem'>): Settings;
// data/mindmap.ts
export interface Mindmap { id: string; content: string; created: number; updated: number }
export function toMillis(value: unknown): number;
export function toMindmap(id: string, data: Record<string, unknown>): Mindmap;
export function sortByCreatedDesc(items: readonly Mindmap[]): Mindmap[];
export function mindmapName(content: string): string;
// data/store.ts
export interface MindmapStore { list(): Promise<Mindmap[]> }  // save / remove / subscribe are added here later
// data/firestoreStore.ts
export class FirestoreMindmapStore implements MindmapStore { constructor(db: Firestore, userId: string); list(): Promise<Mindmap[]> }
```

- [x] **Step 1: 失敗するテストを書く**

```ts
// settings.test.ts — fake storage: (map) => ({ getItem: k => map[k] ?? null })
it('returns defaults for empty storage', () => expect(readSettings(fake({}))).toEqual(DEFAULT_SETTINGS));
it('reads the keys the original extension wrote', () =>
  expect(readSettings(fake({ fontSize: '18', wingMode: 'left', lineColorMode: 'true', filterStrikeThrough: 'true' })))
    .toEqual({ fontSize: 18, wingMode: 'left', lineColorMode: true, filterStrikeThrough: true }));
it('falls back per key on broken or out-of-range values', () =>
  expect(readSettings(fake({ fontSize: '13', wingMode: 'up', lineColorMode: '{', filterStrikeThrough: '1' }))).toEqual(DEFAULT_SETTINGS));
it('returns defaults when storage throws', () =>
  expect(readSettings({ getItem: () => { throw new Error('denied'); } })).toEqual(DEFAULT_SETTINGS));

// mindmap.test.ts
it('normalises timestamps to milliseconds', () => {
  expect(toMillis(1700000000000)).toBe(1700000000000);
  expect(toMillis({ toMillis: () => 42 })).toBe(42);
  expect(toMillis(undefined)).toBe(0);
  expect(toMillis('2024')).toBe(0);
  expect(toMillis(NaN)).toBe(0);
});
it('builds a mindmap from a raw document, tolerating missing fields', () => {
  expect(toMindmap('x', { content: 'a', created: 5, updated: { toMillis: () => 9 } })).toEqual({ id: 'x', content: 'a', created: 5, updated: 9 });
  expect(toMindmap('y', { content: 123 })).toEqual({ id: 'y', content: '', created: 0, updated: 0 });
});
it('sorts newest created first without mutating', () => {
  const items = [mk('a', 1), mk('b', 3), mk('c', 2)];
  expect(sortByCreatedDesc(items).map(i => i.id)).toEqual(['b', 'c', 'a']);
  expect(items.map(i => i.id)).toEqual(['a', 'b', 'c']);
});
it('names a mindmap by its first line', () => {
  expect(mindmapName('Camp\n\tTent')).toBe('Camp');
  expect(mindmapName('  \nx')).toBe('Untitled');
  expect(mindmapName('')).toBe('Untitled');
});
```

- [x] **Step 2: 失敗を確認 → 実装**

`lineColorMode` / `filterStrikeThrough` は文字列が厳密に `'true'` / `'false'` のときだけ採用。`FirestoreMindmapStore.list()` は `getDocsFromServer(collection(db, 'users', userId, 'mindmaps'))` を呼び（`orderBy` は付けない。オフラインで例外にするため `getDocs` ではなく `getDocsFromServer`）、各ドキュメントを `toMindmap` に通す。例外は捕まえずにそのまま投げる。`firestoreStore.ts` は Firestore を呼ぶだけなので単体テストは書かず、Task 11 の実機確認（オフラインで失敗の帯）で確かめる。

- [x] **Step 3: チェックポイント**

---

### Task 5: エディタの文字列操作（textOps）

**Files:**
- Create: `src/editor/textOps.ts`, `src/editor/textOps.test.ts`

**Interfaces:**
- Consumes: `indentLevel`（`src/mindmap/parser.ts`）
- Produces:

```ts
export interface Replacement { from: number; to: number; text: string; selectionStart: number; selectionEnd: number }
export function applyReplacement(value: string, r: Replacement): string;
export function tabReplacement(value: string, selectionStart: number, selectionEnd: number): Replacement;
export function outdentReplacement(value: string, selectionStart: number, selectionEnd: number): Replacement | null;
export function newlineReplacement(value: string, selectionStart: number, selectionEnd: number): Replacement;
export function offsetToLine(value: string, offset: number): number;   // 0-based line index
export function lineIndentLevels(value: string): number[];             // indentLevel per line
```

`Replacement` は「`from`〜`to` を `text` に置き換え、置き換え後の選択範囲はこれ」という 1 回の編集。エディタはこれを 1 回の挿入として入力欄に適用する（元に戻せるようにするため）。

- [x] **Step 1: 失敗するテストを書く**

補助 `run(fn, 'a|b')` — `|` 1 つはカーソル、2 つは選択範囲。結果も同じ記法で返す（`null` は `null`）。

```ts
it('inserts a tab at the caret', () => expect(run(tabReplacement, 'ab|c')).toBe('ab\t|c'));
it('replaces a single-line selection with a tab', () => expect(run(tabReplacement, 'a|bc|d')).toBe('a\t|d'));
it('indents every line touched by a multi-line selection', () =>
  expect(run(tabReplacement, 'a\nb|b\ncc|\nd')).toBe('a\n|\tbb\n\tcc|\nd'));
it('does not indent a line the selection only reaches at column 0', () =>
  expect(run(tabReplacement, 'a|a\nb\n|c')).toBe('|\taa\n\tb\n|c'));
it('outdents one tab or up to four spaces from the caret line', () => {
  expect(run(outdentReplacement, '\t\ta|b')).toBe('\ta|b');
  expect(run(outdentReplacement, '      a|b')).toBe('  a|b');
  expect(run(outdentReplacement, '  a|b')).toBe('a|b');
});
it('outdents all selected lines and reports nothing to do as null', () => {
  expect(run(outdentReplacement, '\ta|a\n\t\tb|b')).toBe('|aa\n\tbb|');
  expect(run(outdentReplacement, 'a|b')).toBeNull();
});
it('keeps the caret at the line start when it sat inside the removed indent', () =>
  expect(run(outdentReplacement, '|\ta')).toBe('|a'));
it('carries the indentation onto the new line', () => {
  expect(run(newlineReplacement, '\t\tab|')).toBe('\t\tab\n\t\t|');
  expect(run(newlineReplacement, '    ab|cd')).toBe('    ab\n    |cd');
  expect(run(newlineReplacement, 'ab|')).toBe('ab\n|');
});
it('does not copy indentation that lies after the caret', () => expect(run(newlineReplacement, '\t|\ta')).toBe('\t\n\t|\ta'));
it('replaces the selection when Enter is pressed', () => expect(run(newlineReplacement, '\ta|bc|d')).toBe('\ta\n\t|d'));
it('maps offsets to lines', () => {
  expect(offsetToLine('ab\ncd\n', 0)).toBe(0);
  expect(offsetToLine('ab\ncd\n', 3)).toBe(1);
  expect(offsetToLine('ab\ncd\n', 6)).toBe(2);
  expect(offsetToLine('ab', 99)).toBe(0);
});
it('reports the indent level of each line', () => expect(lineIndentLevels('a\n\tb\n        c\n')).toEqual([0, 1, 2, 0]));
```

- [x] **Step 2: 失敗を確認 → 実装 → チェックポイント**

複数行かどうかは「選択範囲に `\n` を含むか」。複数行のインデント後は、選択範囲を、対象の最初の行の先頭から最後の行の末尾までにする。

---

### Task 6: 文言、日時、ログインのエラー、状態の遷移

**Files:**
- Create: `src/app/messages.ts`, `src/app/formatDate.ts`, `src/app/authErrors.ts`, `src/app/appState.ts`, それぞれの `*.test.ts`（`messages.ts` は除く）

**Interfaces:**
- Consumes: `Mindmap`, `sortByCreatedDesc`, `mindmapName`
- Produces:

```ts
// messages.ts — exact copy from the spec
export const MSG = {
  preparing: '準備しています',
  signedOut: 'ログインすると、保存してあるマインドマップを開けます',
  loading: 'マインドマップを読み込んでいます',
  loaded: (n: number) => `${n} 件のマインドマップを読み込みました`,
  none: 'まだマインドマップがありません',
  loadFailed: 'マインドマップを読み込めませんでした',
  opened: (name: string) => `「${name}」を開きました`,
  loggedOut: 'ログアウトしました',
  historyLoading: '読み込んでいます…',
  historyFailed: '読み込めませんでした',
  bannerFailed: 'うまく読み込めませんでした。通信の状態を確かめてください。',
  retry: 'もう一度試す',
  sessionChecking: '確認しています…',
  sessionSignedOut: 'ログインしていません',
  login: 'ログイン…', logout: 'ログアウト',
  loginTitle: 'ログイン', loginLead: '保存してあるマインドマップを開きます',
  email: 'メールアドレス', password: 'パスワード', loginSubmit: 'ログイン', loginBusy: 'ログイン中…',
  missingCredentials: 'メールアドレスとパスワードを入力してください',
  editorPlaceholder: 'ここに書いてみましょう',
  mapHint: '左に文字を書くと、ここにマインドマップがあらわれます',
  editorLabel: 'マインドマップのテキスト',
} as const;
// formatDate.ts
export function formatDateTime(millis: number): string;      // local time, 'YYYY/MM/DD HH:MM'
// authErrors.ts
export function loginErrorMessage(error: unknown): string;   // reads error.code
// appState.ts
export interface StatusMessage { text: string; busy: boolean }
export type AuthState = { kind: 'pending' } | { kind: 'signedOut' } | { kind: 'signedIn'; email: string };
export type ListState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'loaded'; items: Mindmap[] } | { kind: 'failed' };
export interface LoginState { open: boolean; busy: boolean; error: string | null }
export interface AppState { auth: AuthState; list: ListState; loadToken: number; openId: string | null; content: string; status: StatusMessage; login: LoginState }
export type AppAction =
  | { type: 'authResolved'; email: string | null }
  | { type: 'listLoadStarted' }
  | { type: 'listLoaded'; token: number; items: Mindmap[] }
  | { type: 'listFailed'; token: number }
  | { type: 'mindmapOpened'; id: string }
  | { type: 'contentChanged'; content: string }
  | { type: 'loginOpened' } | { type: 'loginClosed' } | { type: 'loginSubmitted' } | { type: 'loginFailed'; message: string };
export const initialState: AppState; // auth pending, list idle, loadToken 0, openId null, content '', status { text: MSG.preparing, busy: true }, login closed
export function reduce(state: AppState, action: AppAction): AppState;
```

- [x] **Step 1: 失敗するテストを書く**

```ts
// formatDate.test.ts
it('pads and omits seconds', () => {
  expect(formatDateTime(new Date(2026, 10, 3, 21, 5, 59).getTime())).toBe('2026/11/03 21:05');
  expect(formatDateTime(new Date(2026, 0, 9, 8, 0).getTime())).toBe('2026/01/09 08:00');
});
// authErrors.test.ts
it.each(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'])('%s', code =>
  expect(loginErrorMessage({ code })).toBe('メールアドレスかパスワードが違うみたいです'));
it('maps the remaining codes', () => {
  expect(loginErrorMessage({ code: 'auth/too-many-requests' })).toBe('何度も失敗したため、少し時間をおいてから試してください');
  expect(loginErrorMessage({ code: 'auth/network-request-failed' })).toBe('通信できませんでした。接続を確かめて、もう一度試してください');
  expect(loginErrorMessage({ code: 'auth/other' })).toBe('ログインできませんでした。もう一度試してください');
  expect(loginErrorMessage(new Error('boom'))).toBe('ログインできませんでした。もう一度試してください');
  expect(loginErrorMessage(null)).toBe('ログインできませんでした。もう一度試してください');
});
// appState.test.ts — helper run(...actions) folds from initialState; items = [mk('a','Old\n\tx',1), mk('b','New',2)]
it('starts in the preparing state', () => expect(initialState.status).toEqual({ text: '準備しています', busy: true }));
it('invites sign-in when no session exists', () =>
  expect(run({ type: 'authResolved', email: null })).toMatchObject({ auth: { kind: 'signedOut' }, status: { text: MSG.signedOut, busy: false } }));
it('keeps typed text when the user signs in and closes the dialog', () => {
  const s = run({ type: 'authResolved', email: null }, { type: 'contentChanged', content: 'draft' }, { type: 'loginOpened' },
    { type: 'loginSubmitted' }, { type: 'authResolved', email: 'a@b.c' });
  expect(s).toMatchObject({ content: 'draft', openId: null, auth: { kind: 'signedIn', email: 'a@b.c' }, login: { open: false, busy: false, error: null } });
});
it('shows loading, then the count, newest first, without opening anything', () => {
  const loading = run(signedIn, { type: 'listLoadStarted' });
  expect(loading).toMatchObject({ list: { kind: 'loading' }, loadToken: 1, status: { text: MSG.loading, busy: true } });
  const s = reduce(loading, { type: 'listLoaded', token: 1, items });
  expect(s.list).toEqual({ kind: 'loaded', items: [items[1], items[0]] });
  expect(s).toMatchObject({ status: { text: '2 件のマインドマップを読み込みました', busy: false }, openId: null, content: '' });
});
it('reports an empty list', () =>
  expect(run(signedIn, { type: 'listLoadStarted' }, { type: 'listLoaded', token: 1, items: [] }).status.text).toBe('まだマインドマップがありません'));
it('reports a failure', () =>
  expect(run(signedIn, { type: 'listLoadStarted' }, { type: 'listFailed', token: 1 }))
    .toMatchObject({ list: { kind: 'failed' }, status: { text: MSG.loadFailed, busy: false } }));
it('ignores results from a superseded load', () => {
  const s = run(signedIn, { type: 'listLoadStarted' }, { type: 'listLoadStarted' }, { type: 'listLoaded', token: 1, items });
  expect(s.list).toEqual({ kind: 'loading' });
  expect(reduce(s, { type: 'listFailed', token: 1 }).list).toEqual({ kind: 'loading' });
});
it('ignores a load that finishes after sign-out', () => {
  const s = run(signedIn, { type: 'listLoadStarted' }, { type: 'authResolved', email: null }, { type: 'listLoaded', token: 1, items });
  expect(s.list).toEqual({ kind: 'idle' });
});
it('opens a mindmap, replacing the text', () => {
  const s = run(signedIn, { type: 'listLoadStarted' }, { type: 'listLoaded', token: 1, items }, { type: 'contentChanged', content: 'draft' }, { type: 'mindmapOpened', id: 'a' });
  expect(s).toMatchObject({ openId: 'a', content: 'Old\n\tx', status: { text: '「Old」を開きました', busy: false } });
});
it('ignores an unknown id', () => {
  const before = run(signedIn, { type: 'listLoadStarted' }, { type: 'listLoaded', token: 1, items });
  expect(reduce(before, { type: 'mindmapOpened', id: 'zzz' })).toBe(before);
});
it('clears everything on sign-out', () => {
  const s = run(signedIn, { type: 'listLoadStarted' }, { type: 'listLoaded', token: 1, items }, { type: 'mindmapOpened', id: 'a' }, { type: 'authResolved', email: null });
  expect(s).toMatchObject({ auth: { kind: 'signedOut' }, list: { kind: 'idle' }, openId: null, content: '', status: { text: 'ログアウトしました', busy: false } });
});
it('runs the login dialog', () => {
  const open = run({ type: 'authResolved', email: null }, { type: 'loginOpened' });
  expect(open.login).toEqual({ open: true, busy: false, error: null });
  const busy = reduce(open, { type: 'loginSubmitted' });
  expect(busy.login).toEqual({ open: true, busy: true, error: null });
  expect(reduce(busy, { type: 'loginClosed' }).login.open).toBe(true);            // cannot close while busy
  expect(reduce(busy, { type: 'loginFailed', message: 'x' }).login).toEqual({ open: true, busy: false, error: 'x' });
  expect(reduce(open, { type: 'loginClosed' }).login).toEqual({ open: false, busy: false, error: null });
});
```

`signedIn` は `{ type: 'authResolved', email: 'a@b.c' }`。

- [x] **Step 2: 失敗を確認 → 実装 → チェックポイント**

`authResolved` で `email` が `null` のとき: 直前が `signedIn` なら「ログアウト」の扱い（一覧 idle、`openId` null、本文 空、状態 `MSG.loggedOut`、`loadToken` を 1 つ進めて進行中の読み込みを無効にする）。直前が `pending` なら本文は変えず、状態 `MSG.signedOut`。`listLoaded` / `listFailed` は `token !== state.loadToken` または `auth.kind !== 'signedIn'` なら state をそのまま返す。

---

### Task 7: 部品一式、フォント、確認ページ

**Files:**
- Create: `src/ui/Button.tsx`, `TextField.tsx`, `Card.tsx`, `AlertBanner.tsx`, `Menu.tsx`, `menuKeys.ts`, `menuKeys.test.ts`, `Dialog.tsx`, `LoadingDots.tsx`, `Face.tsx`（各 `.module.css`）, `src/ui/base.css`, `preview/index.html`, `src/dev/Preview.tsx`, `src/vite-env.d.ts`（`/// <reference types="vite/client" />`、CSS Modules の型のため）
- Modify: `package.json`（`@fontsource/zen-maru-gothic` を dependencies に、scripts に `"ui": "vite --open /preview/index.html"`）

**Interfaces:**
- Consumes: `tokens.ts`
- Produces:

```tsx
export function Button(props: { variant?: 'default' | 'primary'; type?: 'button' | 'submit'; disabled?: boolean; block?: boolean; onClick?: () => void; children: ReactNode }): JSX.Element;
export function TextField(props: { label: string; type: 'email' | 'password' | 'text'; value: string; onChange: (value: string) => void; autoComplete?: string; disabled?: boolean }): JSX.Element;
export function Card(props: { className?: string; children: ReactNode }): JSX.Element;
export function AlertBanner(props: { children: ReactNode; action?: ReactNode }): JSX.Element;            // role="alert", sad face on the left
export function Menu(props: { label: string; align?: 'start' | 'end'; children: ReactNode }): JSX.Element;
export function MenuItem(props: { selected?: boolean; onSelect: () => void; children: ReactNode }): JSX.Element; // closes the menu after onSelect
export function MenuHeading(props: { children: ReactNode }): JSX.Element;                                  // not focusable
export function MenuSeparator(): JSX.Element;
export function Dialog(props: { open: boolean; dismissible: boolean; onClose: () => void; label: string; children: ReactNode }): JSX.Element;
export function LoadingDots(props: { size?: 'small' | 'large' }): JSX.Element;
export function Face(props: { kind: 'logo' | 'happy' | 'sad' | 'status'; size: number }): JSX.Element;    // inline SVG, aria-hidden
// menuKeys.ts
export function nextMenuIndex(current: number, key: string, count: number): number | null; // ArrowDown/ArrowUp wrap, Home/End jump, others null
```

- [x] **Step 1: `nextMenuIndex` のテストを書き、失敗を確認して実装**

```ts
expect(nextMenuIndex(0, 'ArrowDown', 3)).toBe(1);
expect(nextMenuIndex(2, 'ArrowDown', 3)).toBe(0);
expect(nextMenuIndex(0, 'ArrowUp', 3)).toBe(2);
expect(nextMenuIndex(1, 'Home', 3)).toBe(0);
expect(nextMenuIndex(1, 'End', 3)).toBe(2);
expect(nextMenuIndex(1, 'a', 3)).toBeNull();
expect(nextMenuIndex(0, 'ArrowDown', 0)).toBeNull();
```

- [x] **Step 2: ガイドを引く** — `npx -y modern-web-guidance@latest retrieve "menu,html"`（プロジェクトの外の作業用ディレクトリで実行）。メニューは Popover API + CSS アンカーポジショニング、ダイアログは `<dialog>` の `showModal()` で作り、ガイドのフォールバック方針は「対象は Chrome のみ」として読み替える。

- [x] **Step 3: フォントと土台の CSS** — `npm install @fontsource/zen-maru-gothic`。`base.css` で `@fontsource/zen-maru-gothic/500.css` と `700.css` を読み、`html, body, #root` を高さ 100%・余白 0・`font-family: var(--mm-font)`・`color: var(--mm-ink)`・`background: var(--mm-bg)` にし、`:focus-visible` の輪（`var(--mm-focus)`、4px）を共通で定義する。

- [x] **Step 4: 部品を実装**

決めごと: 輪郭線・影・角の丸さは仕様書 5 章のとおり（ボタンは pill、線 2px、影 2px 2px）。`Menu` は口のボタン（`aria-haspopup="menu"`、開いている間は白地 + 線 + 影）と `popover` の `role="menu"` の箱。開いたら最初の `MenuItem` にフォーカス、`nextMenuIndex` で上下移動、Enter / Space で決定、Esc で閉じて口に戻す。`MenuItem` は `role="menuitemradio"`（`selected` 指定時は `aria-checked`、黄色地）または `role="menuitem"`。箱は最大高さを持ち、中でスクロールする。`Dialog` は `open` に合わせて `showModal()` / `close()`、背景は `var(--mm-shade)`、Esc と背景クリックは `dismissible` のときだけ `onClose`。`LoadingDots` は青・緑・赤の丸が順に跳ね、`prefers-reduced-motion: reduce` では跳ねずにゆっくり明滅。

- [x] **Step 5: 確認ページ** — `preview/index.html`（`<div id="root">` と `<script type="module" src="/src/dev/Preview.tsx">`）。`Preview.tsx` は `applyTokens(document.documentElement)` を呼び、部品を全状態で並べる（ボタン 2 種と disabled、入力欄、エラーの帯とボタンつきの帯、メニュー（見出し・区切り・選択中・長い名前・30 行）、ダイアログを開くボタン、丸、顔 4 種）。

- [x] **Step 6: 目で確認** — `npm run ui` を起動し、Playwright でスクリーンショットを撮ってモックアップ（`screens-b-v2.html` の 2・6・7 番、`shell-b-v2.html` の 2・3・5 番）と見比べる。キーボードだけで: メニューを開く → 上下 → Enter、Esc で閉じて口にフォーカスが戻る、ダイアログを開く → Tab が中で回る → Esc で閉じる。同梱フォントで描かれていること（`document.fonts.check('500 13px "Zen Maru Gothic"', 'あ')` が `true`）。

- [x] **Step 7: チェックポイント**

---

### Task 8: エディタ

**Files:**
- Create: `src/editor/Editor.tsx`, `src/editor/Editor.module.css`
- Modify: `src/dev/Preview.tsx`

**Interfaces:**
- Consumes: `tabReplacement`, `outdentReplacement`, `newlineReplacement`, `offsetToLine`, `lineIndentLevels`, `Replacement`
- Produces:

```tsx
export interface EditorHandle { focus(): void; jumpTo(position: number): void; getSelectedText(): string; replaceSelection(text: string): void }
export interface EditorProps { value: string; onChange: (value: string) => void; onSelectionChange?: (hasSelection: boolean) => void; placeholder?: string; ariaLabel: string }
export const Editor: ForwardRefExoticComponent<EditorProps & RefAttributes<EditorHandle>>;
```

- [ ] **Step 1: 実装**

決めごと:
- 構造は「行番号の列」+「入力欄の列」。入力欄の列の中で、飾りの層（今いる行の帯、インデントの目印）を `<textarea>` の背面に重ね、`<textarea>` の背景は透明。`<textarea>` は `wrap="off"`、`spellCheck={false}`、`tab-size: 4`、文字 13px、行の高さ 25px 固定、リサイズ不可。
- 行番号と飾りは `<textarea>` の `scroll` に合わせて動かす。
- 今いる行は `offsetToLine(value, selectionStart)`。その行番号は太く濃く。
- インデントの目印: `lineIndentLevels(value)` の段ごとに、点線（2px、`var(--mm-guide)`）の縦線。1 段の幅は「空白 4 つの幅」を `<canvas>` の `measureText` で測る（フォント読み込み後に測り直す）。
- キー: `event.nativeEvent.isComposing` または `keyCode === 229` のときは何もしない。Tab → `tabReplacement`、Shift+Tab → `outdentReplacement`（`null` なら何もしないが既定動作は止める）、Enter → `newlineReplacement`。直前に押されたキーが Esc のときの Tab / Shift+Tab は既定動作に任せる。
- `Replacement` の適用: `setSelectionRange(from, to)` の後 `document.execCommand('insertText', false, text)`（Chrome で元に戻す履歴に乗る）。その後 `setSelectionRange(selectionStart, selectionEnd)`。`execCommand` が `false` を返したら `setRangeText` で代替し、`onChange` を自分で呼ぶ。
- `jumpTo(position)`: 範囲内に丸めてカーソルを置き、フォーカスし、その行が見える位置までスクロール。
- `replaceSelection(text)`: 同じ `execCommand` の経路で選択範囲を置き換える。
- `onSelectionChange` は選択の有無が変わったときだけ呼ぶ。

- [ ] **Step 2: 確認ページに追加** — サンプル本文つきのエディタと、その下に「`jumpTo(20)`」「選択を `**…**` で囲む（`getSelectedText` + `replaceSelection`）」の検証用ボタン、選択の有無の表示。

- [ ] **Step 3: 目と手で確認**（`npm run ui`、Playwright）

- 見た目がモックアップ `shell-b-v2.html` の 1 番と合う（行番号、帯、目印）。
- Tab でタブが入る / 複数行選択で全行が 1 段深くなる / Shift+Tab で戻る / Enter でインデントが続く。それぞれ Ctrl+Z で 1 回ずつ戻る。
- Esc → Tab でフォーカスがエディタの外へ出る。
- 100 行・長い行を入れて縦横にスクロールしても、行番号・帯・目印がずれない。
- タブでインデントした行と、空白 4 つでインデントした行の本文の左端と目印が揃う。
- 検証用ボタン 2 つが動く。
- 日本語入力の変換中の Tab / Enter は自動では試せないので、Task 11 の実機確認の項目に回す。

- [ ] **Step 4: チェックポイント**

---

### Task 9: 図の表示（MindmapView）

**Files:**
- Create: `src/mindmap/measure.ts`, `src/mindmap/MindmapView.tsx`, `src/mindmap/MindmapView.module.css`, `src/mindmap/MindmapView.test.tsx`
- Modify: `src/dev/Preview.tsx`

**Interfaces:**
- Consumes: `parse`, `layoutMindmap`, `MeasureText`, `MindmapSvg`, `Settings`, `mindmapName`, `Face`, `MSG.mapHint`
- Produces:

```tsx
// measure.ts
export function createCanvasMeasurer(): MeasureText;                                   // offscreen canvas, FONT_FAMILY, weight 500 / 700
export function loadFontsFor(text: string): Promise<void>;                              // document.fonts.load for both weights; never rejects
// MindmapView.tsx
export interface MindmapViewProps { source: string; settings: Settings; onNodeClick?: (position: number) => void; measure?: MeasureText }
export function MindmapView(props: MindmapViewProps): JSX.Element;
```

- [ ] **Step 1: 失敗するテストを書く**（`renderToStaticMarkup`、`measure` に `(t, size) => t.length * size` を渡す）

```tsx
it('shows the hint when there is nothing to draw', () => {
  expect(html('')).toContain('左に文字を書くと、ここにマインドマップがあらわれます');
  expect(html('\tindented first line')).toContain('左に文字を書くと、ここにマインドマップがあらわれます');
  expect(html('')).not.toContain('<path');
});
it('draws the map and names it after the first line', () => {
  const out = html('Camp\n\tTent');
  expect(out).toContain('<title>Camp</title>');
  expect(out).toContain('Tent');
  expect(out).not.toContain('左に文字を書くと');
});
it('applies the strike-through filter and font size from settings', () => {
  expect(html('a\n\t~~b~~', { filterStrikeThrough: true })).not.toContain('>b<');
  expect(html('a\n\tb', { fontSize: 36 })).toContain('font-size="36"');
});
```

- [ ] **Step 2: 失敗を確認 → 実装**

決めごと:
- 枠は白地に水玉（`radial-gradient`、`var(--mm-dots)`、18px 間隔）、`overflow: auto`。図は等倍。枠より小さいときは上下左右の中央、大きいときはスクロール（中央寄せでスクロールの左端・上端が切れない作りにする）。
- 枠の何もないところ・ノードの箱の上でのドラッグで `scrollLeft` / `scrollTop` を動かす（Pointer Events、ドラッグ中は `cursor: grabbing`）。リンクの上から始めたドラッグでは動かさず、ドラッグの後にクリックを発火させない。
- `measure` が渡されなければ、マウント後に `createCanvasMeasurer()` を作る（それまでは何も描かない。空の表示も出さない）。
- `source` が変わるたびに、いまの計測で即座に配置して描く。並行して `loadFontsFor(source)` を待ち、終わったら配置し直す（古い呼び出しの結果は捨てる）。
- 空の表示は、黄色の顔（54px）と `MSG.mapHint`。

- [ ] **Step 3: 確認ページに追加して目で確認** — 小さい図、枠より大きい図（60 行）、書式入り（太字・取り消し線・リンク）、線の色分け on、文字サイズ 10 と 24、`left` / `right`、空。モックアップ `screens-b-v2.html` の 1 番と見比べる。箱と文字がずれていないこと（フォント読み込み後）。大きい図をドラッグで動かせること。リンクのクリックで新しいタブが開くこと。

- [ ] **Step 4: チェックポイント**

---

### Task 10: 骨組み（AppView）と、MUI からの差し替え

**Files:**
- Create: `src/app/AppView.tsx`, `src/app/AppView.module.css`, `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`（全面書き直し）, `src/app/main.tsx`, `src/app/index.html`, `src/app/app.css`（`base.css` に統合して削除してよい）, `src/contexts/AuthContext.tsx`, `src/dev/Preview.tsx`, `package.json`, `.eslintrc.cjs`（必要なら）
- Delete: `src/mindmap/mindmap.ts`, `src/mindmap/MindmapCanvas.tsx`, `src/mindmap/bounds.ts`, `src/types/jcanvas.d.ts`, `src/firebase/database.ts`

**Interfaces:**
- Consumes: Task 3〜9 のすべて、`signInWithEmail`, `logout`, `onAuthChange`（`src/firebase/auth.ts`）, `db`（`src/firebase/config.ts`）
- Produces:

```tsx
export interface AppViewProps {
  state: AppState; settings: Settings; measure?: MeasureText;
  onContentChange: (content: string) => void; onOpenMindmap: (id: string) => void; onRetry: () => void;
  onLoginRequest: () => void; onLoginClose: () => void; onLoginSubmit: (email: string, password: string) => void; onLogout: () => void;
}
export function AppView(props: AppViewProps): JSX.Element;
```

- [ ] **Step 1: 失敗するテストを書く**（`renderToStaticMarkup`。`state(...actions)` は `initialState` から `reduce` で作る）

```tsx
it('always shows the frame: title, both menus and the status line', () => {
  const out = view(initialState);
  expect(out).toContain('Mindmap Tab');
  expect(out).toContain('History');
  expect(out).toContain('Session');
  expect(out).toContain('準備しています');
  expect(out).toContain('確認しています…');
  for (const later of ['Edit', 'Layout', 'Settings']) expect(out).not.toContain(`>${later}<`); // menus that come later are not rendered
});
it('signed out: offers login and an empty history', () => {
  const out = view(state({ type: 'authResolved', email: null }));
  expect(out).toContain('ログインしていません');
  expect(out).toContain('ログイン…');
  expect(out).not.toContain('ログアウト');
  expect(out).toContain('まだマインドマップがありません');
  expect(out).toContain('ここに書いてみましょう');
});
it('signed in: shows the address and logout', () => {
  const out = view(state(signedIn));
  expect(out).toContain('a@b.c');
  expect(out).toContain('ログアウト');
  expect(out).not.toContain('ログイン…');
});
it('history while loading and after a failure', () => {
  expect(view(state(signedIn, { type: 'listLoadStarted' }))).toContain('読み込んでいます…');
  const failed = view(state(signedIn, { type: 'listLoadStarted' }, { type: 'listFailed', token: 1 }));
  expect(failed).toContain('読み込めませんでした');
  expect(failed).toContain('うまく読み込めませんでした。通信の状態を確かめてください。');
  expect(failed).toContain('もう一度試す');
});
it('lists mindmaps by name with their created time and marks the open one', () => {
  const out = view(state(signedIn, { type: 'listLoadStarted' }, { type: 'listLoaded', token: 1, items }, { type: 'mindmapOpened', id: 'a' }));
  expect(out).toContain('Old');
  expect(out).toContain(formatDateTime(items[0].created));
  expect(out).toMatch(/aria-checked="true"[^>]*>[\s\S]*?Old/);
  expect(out).not.toContain('うまく読み込めませんでした');
  expect(out).toContain('<title>Old</title>');
});
it('login dialog shows the error and the busy label', () => {
  const failed = view(state({ type: 'authResolved', email: null }, { type: 'loginOpened' }, { type: 'loginFailed', message: 'メールアドレスかパスワードが違うみたいです' }));
  expect(failed).toContain('保存してあるマインドマップを開きます');
  expect(failed).toContain('メールアドレスかパスワードが違うみたいです');
  expect(failed).toContain('autocomplete="username"');
  expect(failed).toContain('autocomplete="current-password"');
  expect(view(state({ type: 'authResolved', email: null }, { type: 'loginOpened' }, { type: 'loginSubmitted' }))).toContain('ログイン中…');
});
```

- [ ] **Step 2: 失敗を確認 → `AppView` を実装**

決めごと:
- 画面は表示領域いっぱいの縦 3 段（ヘッダー / 本体 / ステータスバー）。ページ全体はスクロールさせない。
- ヘッダー: `Face kind="logo"`、「Mindmap Tab」、`<Menu label="History">`、右端に `<Menu label="Session" align="end">`。黄色地、下に 2.5px の線。
- `History`: `list.kind === 'loaded'` で 1 件以上なら各行を `MenuItem`（名前は `mindmapName(content)` を 1 行で省略表示、下に `formatDateTime(created)`、`selected = id === openId`）。それ以外は `MenuHeading` 1 行（`loading` → `MSG.historyLoading`、`failed` → `MSG.historyFailed`、その他 → `MSG.none`）。
- `Session`: `pending` → 見出し `MSG.sessionChecking`。`signedOut` → 見出し `MSG.sessionSignedOut` + 項目 `MSG.login`。`signedIn` → 見出し（メールアドレス）+ 項目 `MSG.logout`。
- 本体: `list.kind === 'failed'` のとき上端に `AlertBanner`（`MSG.bannerFailed`、`Button` で `MSG.retry`）。その下に、`grid-template-columns: var(--mm-editor-fr, 1fr) var(--mm-map-fr, 2fr)` の 2 枚の `Card`（将来の表示切り替えは、この 2 つの変数を変えるだけ）。左に `Editor`（`placeholder = MSG.editorPlaceholder`、`ariaLabel = MSG.editorLabel`）、右に `MindmapView`。
- ステータスバー: `role="status"`、`status.busy` なら `LoadingDots size="small"`、そうでなければ `Face kind="status"`、続けて `status.text`。
- ログインのダイアログ: `Dialog`（`open = login.open`、`dismissible = !login.busy`）。中は ×、`Face kind="happy"`、`MSG.loginTitle`、`MSG.loginLead`、`<form>` に `TextField`（email / `autoComplete="username"`）と `TextField`（password / `autoComplete="current-password"`）、`login.error` があれば `AlertBanner`、`Button variant="primary" type="submit" block`（`login.busy ? MSG.loginBusy : MSG.loginSubmit`、`busy` の間は入力欄もボタンも disabled）。メールとパスワードの入力値は `AppView` の中の state。ダイアログを開くたびにパスワード欄を空にする。
- `openId` が変わったら、エディタの `jumpTo(0)` を呼ぶ。

- [ ] **Step 3: `AuthContext` と `App` を書き直す**

- `AuthContext`: `loading` 中も `children` を描く（今は描かない）。
- `App`: `useReducer(reduce, initialState)`。`settings` は起動時に 1 回 `readSettings(window.localStorage)`。
  - 認証の変化 → `dispatch({ type: 'authResolved', email })`（`user.email ?? ''`）。
  - ログイン中になったら読み込む: `dispatch({ type: 'listLoadStarted' })` の時点のトークン（`loadToken + 1`）を控え、`new FirestoreMindmapStore(db, uid).list()` の成否で `listLoaded` / `listFailed` をそのトークンつきで送る。`onRetry` も同じ処理。
  - `onLoginSubmit`: どちらかが空なら `loginFailed(MSG.missingCredentials)`。そうでなければ `loginSubmitted` → `signInWithEmail` → 失敗時 `loginFailed(loginErrorMessage(e))`（成功時は認証の変化で閉じる）。
  - `onLogout`: `logout()`。失敗しても画面は変えず `console.error`。
- `main.tsx`: MUI を外し、`base.css` を読み、`applyTokens(document.documentElement)` の後に `<App />` を描く。

- [ ] **Step 4: 古いものを消す** — 上の Delete の 5 ファイルを削除。`npm uninstall @mui/material @mui/icons-material @emotion/react @emotion/styled jquery jcanvas @types/jquery`。`src/app/index.html` から Google Fonts の `<link>` 4 行を消し、`<link rel="stylesheet" href="app.css" />` を足す。`grep -rn "@mui\|@emotion\|jquery\|jcanvas" src package.json` が何も返さないこと。

- [ ] **Step 5: 確認ページに全状態を追加** — `AppView` を、固定の高さの枠の中に、次の state で並べる: 確認中 / 未ログイン（空）/ 未ログインで本文あり / ログイン中で読み込み中 / 一覧あり（4 件、1 つ開いている）/ 一覧 0 件 / 読み込み失敗 / ログインのダイアログ / ダイアログのエラー / ダイアログの送信中。コールバックは確認ページ内の `useReducer` につなぎ、メニューから開く・閉じるが実際に動くようにする。

- [ ] **Step 6: 目と手で確認**（`npm run ui`、Playwright）— モックアップ `shell-b-v2.html` の 1〜6 番と見比べる。キーボードだけで `History` を開いて選ぶ → エディタの中身が替わりカーソルが先頭、`Session` → `ログイン…` → ダイアログ → Esc。

- [ ] **Step 7: ビルドを確認** — `npm run build` が成功し、`dist/app/` に `index.html`・`app.js`・`app.css` があり、`dist/assets/` に `.woff2` があること。`grep -c "mui\|jquery" dist/app/app.js` が 0。

- [ ] **Step 8: チェックポイント**

---

### Task 11: マニフェスト、アイコン、掃除、仕上げの確認

**Files:**
- Modify: `manifest.json`, `vite.config.ts`, `src/background/background.ts`, `CLAUDE.md`
- Create: `icons/icon.svg`
- Replace: `icons/icon16.png`, `icon32.png`, `icon48.png`, `icon128.png`

**Interfaces:**
- Consumes: 完成した `dist/`
- Produces: Chrome に読み込める拡張機能

- [ ] **Step 1: `manifest.json`**

- `permissions` を `["storage"]` に（`tabs` を外す）。`web_accessible_resources` を削除。
- `minimum_chrome_version` を追加。値は、実際に使った機能が要る最小の版（アンカーポジショニングなら `"125"`、`<dialog closedby>` を使ったなら `"134"`）。
- CSP を `script-src 'self'; object-src 'self'; connect-src 'self' https://*.googleapis.com; style-src 'self'; font-src 'self';` にする。
- `description` はそのまま。

- [ ] **Step 2: `'unsafe-inline'` を外せるか確かめる** — Step 6 の実機確認でコンソールに `style-src` の違反が出たら、原因（HTML に書かれた `style` 属性）を直す。どうしても直せないものがあれば `style-src 'self' 'unsafe-inline'` に戻し、理由を `CLAUDE.md` に 1 行書く。

- [ ] **Step 3: `background.ts`** — `chrome.runtime.onMessage` の処理を丸ごと消す（`onInstalled` と `action.onClicked` は残す）。

- [ ] **Step 4: フォントのライセンスを同梱** — `vite.config.ts` の `viteStaticCopy` に、`node_modules/@fontsource/zen-maru-gothic/LICENSE` を `dist/licenses/` へ `ZenMaruGothic-OFL.txt` という名前でコピーする設定を足す。`assets/*` のコピー設定は、`assets/` ディレクトリが空でビルドが警告を出すなら外す。

- [ ] **Step 5: アイコン** — `icons/icon.svg`（128×128、黄色 `#FFD84D` の丸、ink `#2D2A32` の輪郭、点の目と弧の口。`Face kind="happy"` と同じ形。背景は透明）を作り、16 / 32 / 48 / 128 px の PNG に書き出して置き換える（Playwright で SVG を開き、背景を透明にして要素のスクリーンショットを撮る、など）。`file icons/*.png` が 4 つとも `PNG image data, N x N` を返すこと。

- [ ] **Step 6: 実機で確認**（Chrome に `dist/` を読み込む。実ログインは洋一郎さんが行う）

`npm run build` の後、確認してもらう項目を一覧にして渡す:
1. 拡張機能が読み込みエラー無しで入り、ツールバーに顔のアイコンが出る。
2. アイコンを押すとタブが開き、未ログインの画面が出る。書くと図が出る。
3. `Session` → `ログイン…` でログインでき、ステータスバーに件数が出る。エディタの中身は変わらない。
4. `History` に作成日時の新しい順で並び、選ぶと本文と図が替わる。
5. 図の中のリンクが新しいタブで開く。
6. 日本語入力の変換中に Tab / Enter を押しても変換が壊れない。
7. DevTools でネットワークを「オフライン」にして再読み込み → 失敗の帯が出る。「もう一度試す」が、オンラインに戻すと成功する。
8. `Session` → `ログアウト` でエディタが空になる。
9. DevTools のコンソールに CSP 違反やエラーが出ていない。

7 番で帯が出ず「まだマインドマップがありません」になった場合は、`getDocsFromServer` がオフラインで例外を出していないので、`firestoreStore.ts` を調べ直す。

- [ ] **Step 7: 大きさを測って報告** — `du -sh dist` と `du -sh dist/assets`、フォントのファイル数。仕様書の見積もり（約 6.9 MB 増）と比べる。

- [ ] **Step 8: `CLAUDE.md` を書き直す** — 今の構成に合わせて: コマンド（`npm test`、`npm run ui` を追加）、ディレクトリの役割（`ui` / `mindmap` / `editor` / `data` / `settings` / `app`）、決めごと（色と形は `tokens.ts` だけ、図の SVG は属性で持つ、画面は `AppView` に props で渡し状態の遷移は `appState.ts`、文言は `messages.ts`）、仕様書と計画への参照、将来の機能の足し方は仕様書 10.3 を見ること。「これから大きく変える」の段落は消す。機密ファイルと MV3 の制約の節は残す。

- [ ] **Step 9: 最後のチェックポイント** — `npm test`、`npm run type-check`、`npm run lint`、`npm run build` がすべてエラー無し。
