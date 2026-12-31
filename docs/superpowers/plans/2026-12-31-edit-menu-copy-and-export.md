# Edit メニュー完全化（太字・取り消し線・コピー 3 種・PNG/JPEG 書き出し）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Edit` メニューに `Bold` / `Strike Through` / `Copy as Plain Text` / `Copy as Markdown` / `Copy as HTML` / `Export as PNG`（透明背景・2x）/ `Export as JPEG`（`#FFFBEF` 背景・2x）を追加し、ステータス通知とフォーカス復帰まで仕上げる。

**Architecture:** テキスト変換（`src/mindmap/exportText.ts`）と SVG 書き出し前処理（`src/mindmap/exportImage.ts`）を DOM 非依存の純粋関数として切り出して TDD で固める。`MindmapView` から `forwardRef` で描画中の `<svg>` 要素を取得できるようにし、`AppView` の `Edit` メニューからエディタの `getSelectedText()` / `replaceSelection()`・クリップボード・画像ダウンロードを呼び出して `statusNotified` で結果を通知する。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server`）, CSS Modules, `navigator.clipboard.writeText`, Canvas 2D API。

**Spec:** `docs/superpowers/specs/2026-12-31-edit-menu-copy-and-export-design.md`

## Global Constraints

- 新しいランタイム依存を入れない（`react`, `react-dom`, `firebase`, `@fontsource/nunito`, `@fontsource/jetbrains-mono` のみ）。
- 色と形は `src/ui/tokens.ts` のみで定義する（JPEG 背景は `colors.bg` = `#FFFBEF`）。
- UI 文言は英語オンリー（`src/app/messages.ts` に集約）。
- HTML コピーは必ず HTML エスケープし、URL は既存の `safeHref`（`src/mindmap/layout.ts`）で `http:` / `https:` のみリンク化する。
- MV3 制約（厳格な CSP `style-src 'self'; font-src 'self'`、`assetsInlineLimit: 0`、外部コード禁止）を維持する。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）には触れず、ステージもしない。
- 各タスクの最後は `npm test && npm run type-check && npm run lint`（Task 3 では `npm run build` も）がエラー無しであることを確認し、`feature/edit-menu-copy-and-export` にコミットする。

---

### Task 1: テキスト変換（`exportText.ts`）と画像書き出し（`exportImage.ts`）

**Files:**
- Create: `src/mindmap/exportText.ts`, `src/mindmap/exportText.test.ts`
- Create: `src/mindmap/exportImage.ts`, `src/mindmap/exportImage.test.ts`

**Interfaces:**
- Consumes: `Node`（`src/mindmap/node.ts`）, `safeHref`（`src/mindmap/layout.ts`）, `colors`（`src/ui/tokens.ts`）
- Produces:
  - `src/mindmap/exportText.ts`:
    - `formatPlainText(source: string): string`
    - `formatMarkdown(root: Node): string`
    - `formatHtml(root: Node): string`
  - `src/mindmap/exportImage.ts`:
    - `ExportImageFormat = 'png' | 'jpeg'`
    - `sanitizeFilename(name: string): string`
    - `prepareExportSvg(svgMarkup: string, options: { width: number; height: number; background?: string; fontFaceCss?: string }): string`
    - `exportSvgAsImage(svg: SVGSVGElement, title: string, format: ExportImageFormat): Promise<void>`

- [ ] **Step 1: 失敗するテストを書く（`src/mindmap/exportText.test.ts`, `src/mindmap/exportImage.test.ts`）**

`src/mindmap/exportText.test.ts`:
- `formatPlainText` が入力テキストをそのまま返すこと
- `formatMarkdown` がネストした木を 2 スペースインデントの `* <source>\n` 箇条書きに変換すること（`filterStrikeThrough` 反映済み `parse` 結果に対して正しく動くこと）
- `formatHtml` がネストした `<ul>` / `<li>` を出力すること
- `formatHtml` が `**bold**` を `<strong>`、`~~strike~~` を `<del>`、`http(s)` リンクを `<a href="...">` に変換すること
- `formatHtml` が `javascript:alert(1)` 等の危険な URL をリンク化せずプレーンテキストにし、`<script>&"'` を正しく HTML エスケープすること

`src/mindmap/exportImage.test.ts`:
- `sanitizeFilename` が禁止文字（`/\:*?"<>|`）や制御文字を `_` に置換し、前後の空白・末尾のドットを落とし、空文字なら `'mindmap'` を返すこと
- `prepareExportSvg` が `xmlns` を保証し、`fontFaceCss` 指定時に `<defs><style>...</style></defs>` を挿入し、`background` 指定時（JPEG 用 `#FFFBEF`）に最背面 `<rect>` を挿入し、`background` 省略時（PNG 用）には背景 `<rect>` を挿入しないこと

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/mindmap/exportText.test.ts src/mindmap/exportImage.test.ts`
Expected: FAIL

- [ ] **Step 3: `src/mindmap/exportText.ts` と `src/mindmap/exportImage.ts` を実装する**

- `exportText.ts`: `escapeHtml` で `&`, `<`, `>`, `"`, `'` をエスケープ。`safeHref` を `src/mindmap/layout.ts` から再利用。
- `exportImage.ts`:
  - `sanitizeFilename`, `prepareExportSvg` を純粋関数として実装。
  - `collectNunitoFontCss()`: `document.styleSheets` から `Nunito` の `CSSFontFaceRule` を走査し、`url(...)` のローカル `.woff2` を `fetch` → Base64 Data URI 化して `@font-face` CSS を生成（例外時は空文字で安全にフォールバック）。
  - `exportSvgAsImage(svg, title, format)`: `XMLSerializer` で SVG を文字列化 → `prepareExportSvg`（`format === 'jpeg'` のとき `background: colors.bg`、`png` は省略）→ `Blob` + `URL.createObjectURL` → `Image` 読み込み → `width * 2` × `height * 2` `<canvas>` へ描画 → `canvas.toBlob` → `<a download="${sanitizeFilename(title)}.${ext}">` クリック → `finally` で確実に `revokeObjectURL`。

- [ ] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors）

- [ ] **Step 5: コミットする**

```bash
git add src/mindmap/exportText.ts src/mindmap/exportText.test.ts src/mindmap/exportImage.ts src/mindmap/exportImage.test.ts
git commit -m "Add pure text/HTML formatters and SVG-to-PNG/JPEG export utilities"
```

---

### Task 2: 英語文言（`messages.ts`）、ステータス通知（`appState.ts`）、`MindmapView` の SVG 参照ハンドル

**Files:**
- Modify: `src/app/messages.ts`, `src/app/messages.test.ts`
- Modify: `src/app/appState.ts`, `src/app/appState.test.ts`
- Modify: `src/mindmap/MindmapSvg.tsx`, `src/mindmap/MindmapView.tsx`, `src/mindmap/MindmapView.test.tsx`

**Interfaces:**
- Produces:
  - `MSG` に仕様書セクション 4.4 の 14 キーを追加
  - `AppAction` に `{ type: 'statusNotified'; text: string }` を追加
  - `MindmapViewHandle`（`getSvgElement(): SVGSVGElement | null`）を `src/mindmap/MindmapView.tsx` からエクスポート

- [ ] **Step 1: 失敗するテストを書く（`messages.test.ts`, `appState.test.ts`）**

- `src/app/messages.test.ts`: 仕様書セクション 4.4 の 14 キーすべてを検証。
- `src/app/appState.test.ts`: `{ type: 'statusNotified', text: 'Copied as Markdown' }` が `status: { text: 'Copied as Markdown', busy: false }` をセットし、他フィールドを変更しないこと。

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/messages.test.ts src/app/appState.test.ts`
Expected: FAIL

- [ ] **Step 3: `messages.ts`, `appState.ts`, `MindmapSvg.tsx`, `MindmapView.tsx` を実装する**

1. `src/app/messages.ts`: 14 キーを追加。
2. `src/app/appState.ts`: `statusNotified` アクションと reducer 分岐を追加。
3. `src/mindmap/MindmapSvg.tsx`: `svgRef?: Ref<SVGSVGElement>` プロパティを追加し `<svg ref={svgRef} ...>` に接続。
4. `src/mindmap/MindmapView.tsx`: `export interface MindmapViewHandle { getSvgElement(): SVGSVGElement | null; }` を定義し、`forwardRef` + `useImperativeHandle` で `svgRef.current` を返すように変更。

- [ ] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors）

- [ ] **Step 5: コミットする**

```bash
git add src/app/messages.ts src/app/messages.test.ts src/app/appState.ts src/app/appState.test.ts src/mindmap/MindmapSvg.tsx src/mindmap/MindmapView.tsx src/mindmap/MindmapView.test.tsx
git commit -m "Add Edit menu messages, statusNotified action, and MindmapView SVG handle"
```

---

### Task 3: `Edit` メニュー配線（`AppView.tsx`, `App.tsx`, `AppSamples.tsx`）、テスト、`CLAUDE.md`、最終確認

**Files:**
- Modify: `src/app/AppView.tsx`, `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/dev/AppSamples.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: Task 1 の `exportText.ts` / `exportImage.ts`, Task 2 の `MSG` / `statusNotified` / `MindmapViewHandle`
- Produces: 完全な `Edit` メニュー（8 項目）とステータス通知・フォーカス復帰

- [ ] **Step 1: 失敗するテストを書く（`src/app/AppView.test.tsx`）**

- `Edit` メニューに全 8 項目（`Bold`, `Strike Through`, `Copy as Plain Text`, `Copy as Markdown`, `Copy as HTML`, `Export as PNG`, `Export as JPEG`, `Delete…`）と 3 本の区切り線が表示されること
- 本文が空のとき、`Bold` / `Strike Through` / Copy 3 種 / Export 2 種がすべて `disabled` であること
- 有効なマインドマップ本文があるとき、Copy 3 種と Export 2 種が有効になり、`Bold` / `Strike Through` は選択無しなら `disabled` のままであること
- パース不能な本文（例: `'\tindented'`）のとき、`Copy as Plain Text` のみ有効で、`Copy as Markdown` / `Copy as HTML` / `Export as PNG` / `Export as JPEG` は `disabled` であること

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/AppView.test.tsx`
Expected: FAIL

- [ ] **Step 3: `AppView.tsx`, `App.tsx`, `AppSamples.tsx`, `CLAUDE.md` を実装する**

1. `src/app/AppView.tsx`:
   - `AppViewProps` に `onNotify: (text: string) => void` を追加。
   - `hasSelection` state を持ち、`Editor` の `onSelectionChange={setHasSelection}` に接続。
   - `mindmapRef = useRef<MindmapViewHandle>(null)` を `MindmapView` に接続。
   - `hasText = state.content.trim().length > 0`、`parsedRoot = useMemo(() => parse(state.content, settings), [state.content, settings])`、`hasDiagram = parsedRoot !== null`。
   - `Bold` / `Strike Through`: `editor.current?.getSelectedText()` が非空なら `replaceSelection` を呼び、既存の `focusRequests`（`useEffect` フォーカス復帰）をインクリメント。
   - Copy 3 種: `navigator.clipboard.writeText(...)` を呼び、成功時に `onNotify(MSG.copiedPlainText / copiedMarkdown / copiedHtml)`、失敗時に `onNotify(MSG.copyFailed)`。
   - Export 2 種: `mindmapRef.current?.getSvgElement()` を `exportSvgAsImage(svg, mindmapName(state.content), format)` に渡し、成功時に `onNotify(MSG.exportedPng / exportedJpeg)`、失敗時に `onNotify(MSG.exportFailed)`。
   - `Edit` メニューに全 8 項目＋`MenuSeparator` 3 本を仕様書通りの順序と活性条件で配置。
2. `src/app/App.tsx`: `onNotify={text => dispatch({ type: 'statusNotified', text })}` を `AppView` へ渡す。
3. `src/dev/AppSamples.tsx`: `onNotify={text => dispatch({ type: 'statusNotified', text })}` を `AppView` へ渡す。
4. `CLAUDE.md`: 新しい仕様書・計画へのリンクを追記する。

- [ ] **Step 4: 最終チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build
```
Expected: 全テスト PASS、type-check / lint / build すべてエラー 0。

- [ ] **Step 5: コミットする**

```bash
git add src/app/AppView.tsx src/app/AppView.test.tsx src/app/App.tsx src/dev/AppSamples.tsx CLAUDE.md
git commit -m "Wire full Edit menu with formatting, copy, and PNG/JPEG export"
```
