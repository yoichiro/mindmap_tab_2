# Layout メニュー・ステータスバー切り替えボタン・ペイン境界ドラッグリサイズ 設計

- 日付: 2026-12-31
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計:
  - `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`（10.3「Layout（表示切り替え）、ステータスバーのボタン」）
  - `docs/superpowers/specs/2026-12-31-settings-menu-design.md`
- 参照元（旧版）: `../mindmap_tab`（`app/index.html` の `#layout` と `.footerButtons`, `app/scripts/newtab.js`）

## 1. 意図

v2 の `Layout` メニュー（`Focus on MindMap` / `Focus on Text` / `MindMap only` / `Text only`）とステータスバー右端の表示切り替えボタンを v3 に移植し、ヘッダーの 5 メニュー構成を完成させる。あわせて v3 ならではの改善として、左右ペインの境界をドラッグ（およびキーボード操作）して任意の割合にリサイズでき、その状態と比率を再読み込み後も保てるようにする。

## 2. ゴール / 対象外 / やってはいけないこと

### ゴール

- ヘッダーに `Layout` メニューを追加し、次の 4 プリセットを切り替えられる。
  - `Focus on MindMap`（左 1 : 右 2、既定）
  - `Focus on Text`（左 2 : 右 1）
  - `MindMap only`（図のみ）
  - `Text only`（エディタのみ）
- ステータスバー右端に、上記 4 プリセットと同じ働きをするミニ分割アイコン付きボタンを並べる。
- `split` 表示中（2 ペイン表示中）は、左右ペインの境界ハンドルをドラッグして任意の割合に変更できる（最小幅で止まり、片方が消えることはない）。キーボード操作とダブルクリック / `Enter` による既定比率リセットにも対応する。
- 選択したモードとドラッグした任意比率を `localStorage` に永続化し、次回起動時に復元する。
- `Text only` でマインドマップを開いたあと 2 ペインや `MindMap only` に切り替えたときも、図が中央ノードへ正しくセンタリングされる。

### 対象外

- `Calendar View`（v2 で `Layout` メニューとステータスバーに載っていたが、別スプリントで実装する）。
- ユーザー新規登録・パスワードリセット。
- レイアウトの端末間同期（Firestore や `chrome.storage.sync` への保存）、および同時に開いている別タブへの即時反映（`storage` イベントの購読）。
- ドラッグで端まで寄せたときに自動で単一ペインへスナップする挙動、および単一ペイン時の端ハンドルからの引き戻し。
- 狭幅画面（v2 の `<=md`）での強制的な単一ペイン切り替え。

### やってはいけないこと

- 新しいランタイム依存（リサイズ用ライブラリやアイコンライブラリ等）を入れること。
- SSR 出力 HTML に `style=` 属性を出すこと（MV3 CSP `style-src 'self'` を維持する）。
- ドラッグ中の 60fps 更新のたびに `parse(content, settings)`（図の再パース）や `localStorage` への書き込みを走らせること。
- 非表示ペインをアンマウントすること（`Editor` の Undo 履歴・選択範囲・スクロール位置を失い、`Text only` 中の PNG/JPEG 書き出しも壊れるため）。
- 既存の v2 設定キーやユーザーデータ（Firestore の `users/{uid}/mindmaps`、`chrome.storage.local` の `contentMap`）の構造に触れること。`manifest.json` も変更しない。

## 3. 制約

- 色と形は `src/ui/tokens.ts` のみ（CSS Modules は `var(--mm-…)` 経由で参照）。
- UI 文言は英語オンリーで `src/app/messages.ts` に集約。
- `AppView` はすべて props で受け取る。
- DOM テスト環境が無いため、計算・変換・永続化のロジックはコンポーネント外の純粋関数に置き、node でユニットテストする。
- MV3 制約（CSP `style-src 'self'; font-src 'self'`、外部コード禁止）を維持する。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。

## 4. アプローチ

レイアウト状態の持ち方について 3 案を比較した。

| 案 | 内容 | 良い点 | 悪い点 |
|---|---|---|---|
| **1. `src/layout/layout.ts` を独立させ、割合ベースの 3 列 CSS Grid で描く（採用）** | `Layout` を `Settings` から分離し、`{ kind: 'split', ratio } \| { kind: 'mindmapOnly' } \| { kind: 'textOnly' }` で保持。ドラッグ中は `AppView` 内のローカル state で CSS 変数を更新し、確定時だけ保存する | ドラッグ中に `parse(content, settings)` が走らない。ウィンドウ幅が変わっても比率が崩れない。純粋関数で node テストが容易 | `AppView` に `layout` / `onLayoutChange` の 2 props が増える |
| 2. `Settings` の中にレイアウトを統合する | `src/settings/settings.ts` にモードと比率を追加し、`writeSetting` を流用する | `AppView` の props が増えない | 高頻度に変わる UI 状態と図・起動設定の責務が混ざる。`parse(content, settings)` の再実行を避けるための追加リファクタが要る |
| 3. 左ペインのピクセル幅（px）で持つ | `ratio` の代わりに px 幅を保存する | ドラッグ計算が単純 | ウィンドウ幅やモニタ変更時に比率が崩れ、`1:2` / `2:1` プリセットと噛み合わない |

洋一郎さんが**案 1** を選択。理由: パフォーマンス・責務の分離・リサイズ耐性・テスト容易性のすべてが最もきれいで、`Settings` との対称性も良い。

## 5. データモデル・純粋ロジック・永続化（`src/layout/layout.ts`）

### 5.1 型と定数

```ts
export type LayoutPreset = 'focusMindmap' | 'focusText' | 'mindmapOnly' | 'textOnly';

export type Layout =
  | { kind: 'split'; ratio: number } // editor width fraction in [0.15, 0.85]
  | { kind: 'mindmapOnly' }
  | { kind: 'textOnly' };
```

- `MIN_RATIO = 0.15` / `MAX_RATIO = 0.85`（左右どちらも最低 15% は残る）
- `MIN_PANE_PX = 160`（ウィンドウが十分広い場合はピクセル幅の下限も守る）
- `STEP_RATIO = 0.05`（キーボードの `ArrowLeft` / `ArrowRight` 1 回あたりの変化量）
- `PRESET_TOLERANCE = 0.005`（保存の丸め誤差や手動ドラッグ時のプリセット一致判定に使う許容幅）
- `DEFAULT_LAYOUT: Layout = { kind: 'split', ratio: 1 / 3 }`（`focusMindmap` と同一）
- `LAYOUT_KEY = 'layout'`（v3 新規の `localStorage` キー。v2 に同名のキーは無いため既存データと衝突しない）

プリセット対応表:

| `LayoutPreset` | `Layout` |
|---|---|
| `focusMindmap` | `{ kind: 'split', ratio: 1 / 3 }` |
| `focusText` | `{ kind: 'split', ratio: 2 / 3 }` |
| `mindmapOnly` | `{ kind: 'mindmapOnly' }` |
| `textOnly` | `{ kind: 'textOnly' }` |

### 5.2 純粋関数

- `clampRatio(ratio: number, containerWidth?: number): number`:
  - 非有限値（`NaN` / `±Infinity`）は `DEFAULT_LAYOUT.ratio`（`1 / 3`）を返す。
  - `MIN_RATIO`〜`MAX_RATIO` でクランプする。
  - `containerWidth` が正の有限値として渡された場合、有効幅（`containerWidth`）から `minPxRatio = MIN_PANE_PX / containerWidth` を計算し、`minPxRatio <= 0.5` のときは `Math.max(MIN_RATIO, minPxRatio)` 〜 `Math.min(MAX_RATIO, 1 - minPxRatio)` にさらに収める（コンテナが極端に狭く `minPxRatio > 0.5` のときは比率クランプのみを優先し、逆転させない）。
- `presetLayout(preset: LayoutPreset): Layout`: プリセットを `Layout` に変換する。
- `activePreset(layout: Layout): LayoutPreset | null`:
  - `mindmapOnly` / `textOnly` は対応するプリセットを返す。
  - `split` は `|ratio - 1/3| <= PRESET_TOLERANCE` なら `'focusMindmap'`、`|ratio - 2/3| <= PRESET_TOLERANCE` なら `'focusText'`、それ以外は `null`。
- `layoutsEqual(a: Layout, b: Layout): boolean`:
  - `kind` が同じで、`split` 同士なら `Math.abs(a.ratio - b.ratio) < 1e-6`（小数第 4 位丸めと整合）のとき `true`。
- `ratioFromPointer(clientX: number, containerLeft: number, containerWidth: number, handleWidth: number): number | null`:
  - `containerWidth <= handleWidth` や非有限値では `null` を返す（呼び出し側は現在値を維持する）。
  - 可用幅 `available = containerWidth - handleWidth` に対して、ハンドルの中心を基準にした割合 `(clientX - containerLeft - handleWidth / 2) / available` を `clampRatio(..., available)` に通して返す。
- `stepRatio(ratio: number, delta: number, containerWidth?: number): number`:
  - `clampRatio(ratio + delta, containerWidth)` を返す。
- `gridFractions(ratio: number): { editor: string; map: string }`:
  - `r = clampRatio(ratio)` として、小数第 4 位に丸めた `{ editor: `${r.toFixed(4)}fr`, map: `${(1 - r).toFixed(4)}fr` }` を返す。
- `readLayout(storage: Pick<Storage, 'getItem'>): Layout`:
  - `getItem('layout')` が例外・未設定・空文字・不正形式なら `DEFAULT_LAYOUT`。
  - `'mindmapOnly'` → `{ kind: 'mindmapOnly' }`。
  - `'textOnly'` → `{ kind: 'textOnly' }`。
  - `'split:<number>'` → 厳密に有限かつ `MIN_RATIO <= n && n <= MAX_RATIO` のときだけ `{ kind: 'split', ratio: n }`（範囲外やゴミ文字列は `DEFAULT_LAYOUT` に戻す）。
- `writeLayout(storage: Pick<Storage, 'setItem'>, layout: Layout): boolean`:
  - `'mindmapOnly'` / `'textOnly'` / `` `split:${clampRatio(layout.ratio).toFixed(4)}` `` を書き込む。
  - `1/3` は `'split:0.3333'`、`2/3` は `'split:0.6667'` となり、読み戻したとき `PRESET_TOLERANCE`（`0.005`）内で元のプリセットに一致する。
  - `setItem` が例外を投げた場合は握って `false` を返す（成功は `true`）。

ストレージアクセス自体は既存の `lazyStorage(() => window.localStorage)`（`src/settings/settings.ts`）を再利用する。

## 6. UI 構成（`src/app/AppView.tsx`, `src/app/AppView.module.css`, `src/app/messages.ts`）

### 6.1 ヘッダー `Layout` メニュー

ヘッダーの並びは `History` / `Edit` / **`Layout`** / `Settings` /（余白）/ `Session`。

既存の `Menu` / `MenuItem`（`selected` を渡すと `role="menuitemradio"`）を使い、見出し・区切り線なしの 4 項目（常に有効）を次の順で置く:

1. `Focus on MindMap`
2. `Focus on Text`
3. `MindMap only`
4. `Text only`

`activePreset(layout)` と一致する項目だけ `selected={true}` になる。ドラッグで任意の割合になっている間（`activePreset(layout) === null`）は、4 項目すべて `aria-checked="false"`。

### 6.2 ステータスバー右端の 4 切り替えボタン

- 既存の `<footer role="status">` から `role="status"` を**左側のメッセージ領域 `<span>` に移動**し、右端ボタンのラベルがライブリージョン読み上げに混ざらないようにする。
- 右端に `margin-left: auto` で 4 ボタングループ（`role="group"`、`aria-label={MSG.layoutMenu}`）を置く。
- 並びはメニューと同じ 4 プリセット（`Focus on MindMap`, `Focus on Text`, `MindMap only`, `Text only`）。
- 各ボタンはステッカー UI に合わせたコンパクトな角丸ボタン＋**インライン SVG のミニ分割アイコン**（`currentColor` 描画、`aria-hidden="true"`、外部画像ファイル不要）。
  - `Focus on MindMap`: 縦に 1:2 分割された長方形（右が強調塗り）
  - `Focus on Text`: 縦に 2:1 分割された長方形（左が強調塗り）
  - `MindMap only`: 右側に単一の図表現がある長方形
  - `Text only`: 左側に横線（テキスト）表現がある長方形
- 各ボタンに `type="button"`、`aria-label`、`title`、`aria-pressed={active === preset}` を付ける。`aria-pressed="true"` のボタンは背景 `--mm-yellow` で強調する（任意比率時は 4 つとも `false`）。

### 6.3 ペイン境界のドラッグハンドルとグリッド

- `.panes` のレイアウト:
  - `split` 時: 3 列 Grid（`minmax(0, var(--mm-editor-fr, 1fr)) 14px minmax(0, var(--mm-map-fr, 2fr))`、`gap: 0`）。既存の `gap: 14px` をそのままハンドル列に置き換える。
  - `mindmapOnly` / `textOnly` 時: 1 列 Grid（`minmax(0, 1fr)`）。ハンドルは描画せず、隠す側のペイン `<Card>` に非表示クラス（`display: none`）を付ける。
- ハンドル（`split` 時のみ描画）:
  - 14px 幅 × 縦いっぱいの当たり判定（`cursor: col-resize`、`touch-action: none`）。中央にステッカー調のピル型つまみを置く（通常は控えめな `--mm-guide`、ホバー / フォーカス / ドラッグ中は `--mm-yellow` ＋ `--mm-ink` 枠）。
  - ARIA とフォーカス: `role="separator"`、`aria-orientation="vertical"`、`aria-label={MSG.layoutResize}`、`tabIndex={0}`、`aria-valuemin={15}`、`aria-valuemax={85}`、`aria-valuenow={Math.round(effectiveRatio * 100)}`。
  - ポインタ操作:
    - `onPointerDown`（主ボタン `button === 0` のみ）: `setPointerCapture(pointerId)` でキャプチャし、ドラッグ状態を開始（`user-select: none`）。
    - `onPointerMove`: `ratioFromPointer` で新しい比率を計算し、`AppView` 内の `dragRatio` だけを更新。
    - `onPointerUp`: 最終の `dragRatio` を確定して `dragRatio` を `null` に戻し、`onLayoutChange({ kind: 'split', ratio })` を呼ぶ。
    - `onPointerCancel`: `dragRatio` を `null` に戻し、`onLayoutChange` は呼ばずに元の比率を維持する。
  - ダブルクリック / `Enter`: 既定の `Focus on MindMap`（`presetLayout('focusMindmap')`）へリセットし、`onLayoutChange` を呼ぶ。
  - キーボード操作:
    - `ArrowLeft`: `stepRatio(effectiveRatio, -STEP_RATIO, availableWidth)` → `onLayoutChange`
    - `ArrowRight`: `stepRatio(effectiveRatio, STEP_RATIO, availableWidth)` → `onLayoutChange`
    - `Home`: `clampRatio(MIN_RATIO, availableWidth)` → `onLayoutChange`
    - `End`: `clampRatio(MAX_RATIO, availableWidth)` → `onLayoutChange`

### 6.4 追加する英語文言（`src/app/messages.ts`）

| キー | 文言 |
|---|---|
| `layoutMenu` | `Layout` |
| `layoutFocusMindmap` | `Focus on MindMap` |
| `layoutFocusText` | `Focus on Text` |
| `layoutMindmapOnly` | `MindMap only` |
| `layoutTextOnly` | `Text only` |
| `layoutResize` | `Resize editor and mindmap panes` |
| `layoutSaveFailed` | `Could not save layout` |

## 7. 配線とエッジケース

### 7.1 `App.tsx` と `AppView.tsx` の配線

- `AppViewProps` に `layout: Layout` と `onLayoutChange: (layout: Layout) => void` を追加する。
- `App.tsx`:
  - `const [layout, setLayout] = useState(() => readLayout(storage))`（既存のモジュールスコープ `storage` を共用）。
  - `onLayoutChange`: `layoutsEqual(layout, next)` が `true` なら何もしない（書き込みも通知もしない）。違えば `writeLayout(storage, next)` を呼び、成否にかかわらず `setLayout(next)`。`false` のときだけ `dispatch({ type: 'statusNotified', text: MSG.layoutSaveFailed })`。成功時は通知しない。
- `AppView.tsx`:
  - `dragRatio: number | null` をローカル state として保持し、描画に使う比率を `effectiveRatio = dragRatio ?? (layout.kind === 'split' ? layout.ratio : DEFAULT_LAYOUT.ratio)` とする。
  - `useBrowserLayoutEffect` で `.panes` の ref に対し `gridFractions(effectiveRatio)` を使って `style.setProperty('--mm-editor-fr', editor)` と `style.setProperty('--mm-map-fr', map)` を反映する（SSR 出力 HTML には `style=` 属性を含めない）。
  - `layout.kind` が `split` から単一ペインへ切り替わった場合は、`dragRatio` を無視（およびリセット）する。

### 7.2 重要エッジケース

1. **`Text only` 中にマップを開いてから図を表示する（センタリング対策）**:
   - 現在の `MindmapView` の `centerer.sync` は、枠幅が 0 のまま `drawable: true` で一度呼ばれると「センタリング済み」と誤認し、あとから図を表示しても中央ノードへスクロールしない。
   - `MindmapViewProps` に `visible?: boolean`（既定 `true`）を追加し、`centerer.sync` へ渡す `drawable` を `layout !== null && visible` にする。`AppView` は `visible={layout.kind !== 'textOnly'}` を渡す。
2. **非表示ペインの保持**:
   - `Editor` と `MindmapView` はアンマウントせず CSS `display: none` で隠す。そのため、`MindMap only` / `Text only` を行き来しても Undo 履歴・選択範囲・スクロール位置が維持される。
   - `Text only` 中も `<MindmapSvg>` は `width` / `height` 属性付きで存在するため、`Edit > Export as PNG / JPEG` がそのまま動作する。
3. **`MindMap only` 中のノードクリック**:
   - 勝手にレイアウトを戻さず `MindMap only` のままにする（裏でエディタのカーソル位置だけ更新される）。
4. **ストレージがブロックされている環境**:
   - `lazyStorage` 経由で読み書きの例外を吸収し、既定 `Focus on MindMap` で起動。切り替えやドラッグは画面に反映され、ステータスバーに `Could not save layout` が表示される。
5. **プレビュー（`src/dev/AppSamples.tsx`）**:
   - `DEFAULT_LAYOUT` を初期値にした state で `layout` を持ち、`onLayoutChange={setLayout}` を渡す。`localStorage` には書き込まない。

## 8. テストと確認

### ユニットテスト（TDD / Vitest node 環境）

- `src/layout/layout.test.ts`:
  - `clampRatio`: 範囲内、下限未満、上限超過、`NaN`/`±Infinity`、`containerWidth` による `MIN_PANE_PX` 制約、極狭コンテナでのフォールバック。
  - `presetLayout` / `activePreset`: 4 プリセットの変換、`1/3` / `2/3` の丸め値（`0.3333` / `0.6667`）が一致すること、許容幅外の任意比率で `null` になること。
  - `layoutsEqual`: 同種一致・微差一致・異値不一致・異種不一致。
  - `ratioFromPointer`: 中央・左端・右端・クランプ・`containerWidth <= handleWidth` 時の `null`。
  - `stepRatio`: `+0.05` / `-0.05`・クランプ。
  - `gridFractions`: `1/3` → `{ editor: '0.3333fr', map: '0.6667fr' }` 等。
  - `readLayout` / `writeLayout`: 4 プリセット・任意比率の往復、未設定・空文字・壊れた値・範囲外値・ストレージ例外時の `DEFAULT_LAYOUT` フォールバック、`setItem` 例外時の `false` 戻り値。
- `src/app/messages.test.ts`: 6.4 の 7 キーと文言。
- `src/app/AppView.test.tsx`:
  - 既存の「`Layout` が描画されない」検査を更新し、ヘッダーメニューの並びが `History`, `Edit`, `Layout`, `Settings`, `Session` の順であることを確認。
  - `Layout` メニューの 4 項目が `role="menuitemradio"`・常に有効で、`activePreset` に応じて `aria-checked="true"` が移り、任意比率（例: `0.5`）では 4 つとも `false` になること。
  - ステータスバーの `role="status"` に右端 4 ボタンが含まれず、`role="group"` 内に 4 ボタンがあり、`aria-pressed` がメニューと連動（任意比率時はすべて `false`）すること。
  - `split` 時に `role="separator"` が描画され、`aria-valuenow` が割合（%）に一致し、`mindmapOnly` / `textOnly` 時はハンドルが描画されず非表示クラスが付くこと。
  - SSR HTML に `style=` 属性が出ないこと。
- `src/mindmap/MindmapView.test.tsx` / `src/mindmap/centering.test.ts`:
  - `visible: false` で一度 `sync` したあと `visible: true` になると、中央ノードへのセンタリングが実行されること。

### ブラウザ・実機確認

- プレビューページ（`npm run ui`）: `Layout` メニューとステータスバー 4 ボタンの連動、境界ドラッグ・ダブルクリックリセット・キーボード操作（`ArrowLeft` / `ArrowRight` / `Home` / `End` / `Enter`）、ドラッグ中のテキスト選択誤爆が無いこと、コンソールエラー 0。
- ビルドした `dist/`（Playwright Chromium で `chrome-extension://` として読み込み）:
  - プリセットおよびドラッグした任意比率が `localStorage.layout` に保存され、再読み込み後に復元されること。
  - `Text only` 状態でマップを開いたあと `MindMap only` や `Focus on MindMap` に戻したとき、図が中央ノードへセンタリングされること。
  - コンソールエラー 0、ページエラー 0。

### チェックポイントとドキュメント

- `npm test && npm run type-check && npm run lint && npm run build` がすべてエラー 0（lint は既知の `no-console` 23 件以下・新規警告 0）。
- `CLAUDE.md` 更新:
  - Design spec / Plan のリンクに `2026-12-31-layout-menu-design.md` と対応プランを追記。
  - Layout of `src/` に `layout/` を追記。
  - `Existing user data` に `layout` キー（v3 新規、`localStorage`、`'split:<ratio>'` / `'mindmapOnly'` / `'textOnly'`）を追記。

## 9. 実装者に任せること

- `src/layout/layout.ts` 内の内部ヘルパー分割や、`LayoutItems` / `LayoutButtons` / `PaneResizer` のような `AppView.tsx` 内コンポーネント（または小モジュール）の切り方。
- ステータスバーの 4 ミニ分割アイコンの細かな SVG パス座標（ステッカー UI の線幅・角丸と調和していればよい）。
- ドラッグハンドルのつまみのサイズ・ホバー遷移の細部（`src/ui/tokens.ts` のトークンだけで表現すること）。
