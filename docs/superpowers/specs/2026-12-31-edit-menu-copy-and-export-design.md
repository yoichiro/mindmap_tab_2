# Edit メニュー完全化（太字・取り消し線・コピー 3 種・PNG/JPEG 書き出し）設計

- 日付: 2026-12-31
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計:
  - `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`
  - `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md`
  - `docs/superpowers/specs/2026-12-31-crud-local-storage-and-node-jump-design.md`
- 参照元（旧版）: `../mindmap_tab`（`app/index.html`, `app/scripts/newtab.js`）

## 1. 意図

`Edit` メニューには現在 `Delete…` のみが入っている。本設計では v2 版にあった残りすべての `Edit` 機能（書式挿入 2 種・テキストコピー 3 種・画像書き出し 2 種）を v3 のアーキテクチャ（自作エディタ・SVG 描画・厳格な MV3 CSP・英語 UI）に沿って追加し、「書く → 保存する → 共有・再利用する」体験を完成させる。

## 2. ゴール / 対象外

### ゴール

- `Edit` メニューに以下の 7 項目を追加し、v2 互換の並び順・区切り線で配置する:
  - `Bold`, `Strike Through`
  - `Copy as Plain Text`, `Copy as Markdown`, `Copy as HTML`
  - `Export as PNG`, `Export as JPEG`
  - （既存の `Delete…` は末尾に維持）
- テキスト変換（Markdown / HTML）を DOM に依存しない純粋関数モジュール（`src/mindmap/exportText.ts`）として実装し、HTML エスケープと安全な URL 判定（`http:` / `https:` のみリンク化）を保証する。
- SVG からの高解像度（2x）PNG / JPEG 書き出し（`src/mindmap/exportImage.ts`）を実装する:
  - **PNG**: 透明背景（`image/png`）
  - **JPEG**: ステッカー UI の地色 `#FFFBEF`（`colors.bg`）背景（`image/jpeg`, quality `0.92`）
  - 書き出し用 SVG 文字列に同梱 `Nunito` フォントの `@font-face` を一時埋め込みし、単体画像として描画しても書体が崩れないようにする（取得失敗時はシステムフォントへ安全にフォールバック）。
- コピー・書き出しの成功／失敗をステータスバーへ通知する。

### 対象外

- キーボードショートカット（`Ctrl+B` など）の追加（メニュー操作に集中）。
- SVG ファイル単体としての書き出し。
- `Layout` メニュー、`Settings` メニュー、Calendar View、新規ユーザー登録・パスワードリセット。

## 3. テキスト変換・クリップボード・画像書き出し設計

### 3.1 `src/mindmap/exportText.ts`（純粋関数）

- `formatPlainText(source: string): string`
  - `source` をそのまま返す。
- `formatMarkdown(root: Node): string`
  - v2 互換の 2 スペースインデント箇条書き:
    ```markdown
    * Root
      * Child 1
        * Grandchild
      * Child 2
    ```
  - 各行は `${'  '.repeat(level)}* ${node.source}\n`。
- `formatHtml(root: Node): string`
  - v2 互換のネストした `<ul>` / `<li>` 文字列を返す。
  - HTML は要素間に空白・改行を入れずに出力する（v2 の整形出力とは異なる）。
  - 各ノードの中身は `node.tokens` を順に HTML 化する:
    - テキストは `&`, `<`, `>`, `"`, `'` をエスケープ。
    - `token.hasUrl()` かつ `safeHref(token.url)`（`http:` / `https:` のみ許可、`layout.ts` と同じルール）のとき `<a href="${escapeHtml(href)}">${escapedText}</a>`。安全な URL でない場合はエスケープ済みテキストのみ出力。
    - `token.isBold()` は `<strong>…</strong>`、`token.isStrikeThrough()` は `<del>…</del>` で囲む（両方 true の場合は `<del><strong>…</strong></del>`）。
- `copyToClipboard(text: string): Promise<void>`（または呼び出し元の小さなヘルパー）
  - `navigator.clipboard.writeText(text)` を使用。

### 3.2 `src/mindmap/exportImage.ts`（SVG → PNG / JPEG）

- **純粋な補助関数（Vitest で直接テスト）**:
  - `sanitizeFilename(name: string): string`
    - 制御文字およびファイル名禁止文字（`/\:*?"<>|`）を `_` に置換し、前後の空白・末尾のドットを除去。空になったら `'mindmap'` を返す。
  - `prepareExportSvg(svgMarkup: string, options: { width: number; height: number; background?: string; fontFaceCss?: string }): string`
    - クローン／シリアライズ済み SVG 文字列に対し:
      - `xmlns="http://www.w3.org/2000/svg"` を保証。
      - `fontFaceCss` が非空なら `<defs><style><![CDATA[${fontFaceCss}]]></style></defs>` を `<svg ...>` の直後に挿入（CSS 中の `]]>` は CDATA を分割して無害化）。
      - `background` が指定されていれば（JPEG 時は `colors.bg` = `#FFFBEF`）、最背面に `<rect width="${width}" height="${height}" fill="${background}"/>` を挿入。
- **ブラウザ側ラスタライズ（`exportSvgAsImage`）**:
  - `format: 'png' | 'jpeg'`、`scale = 2`（Retina 対応）。canvas が Chrome の上限（一辺 32,767 px、面積 268,435,456 px）を超える場合は、純粋関数 `exportScale(width, height)` で上限内に収まるまで倍率を下げる。
  - ファイル名の元になる `title` は、パース済みルートノードの表示テキスト（`root.text`。書式記号や URL を含まない）。
  - 読み込み済みスタイルシート（`document.styleSheets`）から `Nunito` の `@font-face` ルール（`font-family` に `Nunito` を含むもの）を収集し、`url(...)` の `.woff2` を拡張機能自身のローカル URL から `fetch()` → Base64 Data URI 化して `fontFaceCss` を組み立てる（収集や `fetch` に失敗した場合は空文字で安全に継続）。
  - `prepareExportSvg(...)` で組み立てた SVG 文字列を `Blob`（`image/svg+xml;charset=utf-8`）→ `URL.createObjectURL` → `Image` で読み込み、`width * scale` × `height * scale` の `<canvas>` に描画（JPEG 時は念のため canvas 側も `colors.bg` で塗りつぶし）。
  - `canvas.toBlob`（PNG: `'image/png'`、JPEG: `'image/jpeg', 0.92`）で Blob を生成し、一時的な `<a download="${sanitizeFilename(title)}.${ext}">` をクリックしてダウンロード、Object URL を `finally` で確実に `revokeObjectURL` する。
- **CSP への影響**:
  - `manifest.json` の `style-src 'self'; font-src 'self'` はページ DOM に対する制約であり、エクスポート用に生成する独立した SVG Blob 内の `<style>` や `fetch`（`'self'` の拡張機能ローカル `.woff2`）は CSP に違反しない。

### 3.3 `MindmapView` のハンドル公開（`src/mindmap/MindmapView.tsx`）

- `MindmapView` を `forwardRef<MindmapViewHandle, MindmapViewProps>` に拡張し、`getSvgElement(): SVGSVGElement | null` を公開する（描画中の `<svg>` に ref を張る）。

## 4. `Edit` メニュー・状態・英語文言

### 4.1 `Edit` メニューの構成と活性条件

| 項目 | 活性条件 |
|---|---|
| `Bold` | `hasSelection`（エディタに選択テキストあり） |
| `Strike Through` | `hasSelection` |
| *(separator)* | |
| `Copy as Plain Text` | `state.content.trim().length > 0` |
| `Copy as Markdown` | `hasDiagram`（`parse(state.content, settings) !== null`） |
| `Copy as HTML` | `hasDiagram` |
| *(separator)* | |
| `Export as PNG` | `hasDiagram` |
| `Export as JPEG` | `hasDiagram` |
| *(separator)* | |
| `Delete…` | `state.openId !== null && !state.deleteDialog.busy` |

### 4.2 書式挿入とフォーカス復帰

- `AppView` は `Editor` の `onSelectionChange` で `hasSelection` を保持する。
- `Bold` / `Strike Through` 選択時:
  - `editorRef.current?.getSelectedText()` が非空なら `editorRef.current.replaceSelection(wrapLines(selected, marker))` を実行（`marker` は `**` または `~~`）。
  - 書式記号は 1 行の中でのみ解釈されるため、`src/editor/textOps.ts` の純粋関数 `wrapLines` が選択範囲を行ごとに囲む:
    - 各行の先頭のタブ・スペース（インデント）と末尾の空白は記号の外側に残す。
    - 空行・空白のみの行は変更しない。
    - 改行（`\n` / `\r\n`）はそのまま保持する。
    - 前後に空白のない 1 行の選択は、そのまま `**text**` / `~~text~~` になる。
  - `Menu.close()` がトリガーボタンへフォーカスを戻すため、`History → New` と同じく `focusRequest` カウンタ経由の `useEffect` でエディタへフォーカスを戻す。

### 4.3 ステータス通知（`src/app/appState.ts`）

- `AppAction` に `{ type: 'statusNotified'; text: string }` を追加し、`{ ...state, status: { text: action.text, busy: false } }` に遷移させる。

### 4.4 追加する英語文言（`src/app/messages.ts`）

| キー | 値 |
|---|---|
| `editBold` | `Bold` |
| `editStrikeThrough` | `Strike Through` |
| `copyPlainText` | `Copy as Plain Text` |
| `copyMarkdown` | `Copy as Markdown` |
| `copyHtml` | `Copy as HTML` |
| `exportPng` | `Export as PNG` |
| `exportJpeg` | `Export as JPEG` |
| `copiedPlainText` | `Copied as plain text` |
| `copiedMarkdown` | `Copied as Markdown` |
| `copiedHtml` | `Copied as HTML` |
| `copyFailed` | `Could not copy to clipboard` |
| `exportedPng` | `Exported as PNG` |
| `exportedJpeg` | `Exported as JPEG` |
| `exportFailed` | `Could not export image` |

## 5. テスト・プレビュー・確認

- **ユニットテスト（TDD）**:
  - `src/mindmap/exportText.test.ts`: `formatPlainText`, `formatMarkdown`, `formatHtml`（ネスト・太字・取り消し線・安全 URL・`javascript:` 無害化・HTML エスケープ・`filterStrikeThrough` 連携）。
  - `src/mindmap/exportImage.test.ts`: `sanitizeFilename`, `prepareExportSvg`（PNG 透明 / JPEG `#FFFBEF` 背景矩形・`@font-face` 挿入・`xmlns` 保証）。
  - `src/app/messages.test.ts`, `src/app/appState.test.ts`, `src/app/AppView.test.tsx`: 新メッセージ 14 件、`statusNotified`、`Edit` メニュー全 8 項目と活性/非活性条件。
- **プレビュー（`src/dev/AppSamples.tsx`）**: `onNotify` 等を配線し、プレビュー上でも `Edit` メニュー一式が動作するようにする。
- **チェックポイント**: `npm test`, `npm run type-check`, `npm run lint`, `npm run build` がすべてエラー無し。
