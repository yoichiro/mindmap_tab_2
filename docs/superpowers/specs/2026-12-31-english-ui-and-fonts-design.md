# 英語 UI 化とフォント構成の見直し 設計

- 日付: 2026-12-31
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計: `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`
- 参照元（旧版）: `../mindmap_tab`（v3.3.2、実質英語オンリー構成）

## 1. 意図

Mindmap Tab の既存ユーザーは主に海外ユーザーであるため、UI 表記を英語オンリーに統一する。あわせて、日本語フォント（`Zen Maru Gothic`、約 6.9 MB）の同梱をやめ、以下の 2 つの英語フォントを同梱する構成に切り替える。

- **UI 全体・マインドマップ図**: **Nunito**（丸みがあり親しみやすく、小さい文字サイズでも読みやすい）
- **エディタ部**: **JetBrains Mono**（等幅フォント。インデントの深さ、点線ガイド、`**太字**` / `~~取り消し線~~` などの記号が揃い、アウトライン編集がしやすい）

これにより、ステッカー UI のやさしく親しみやすい雰囲気を保ちつつ、配布パッケージのサイズを大幅に削減（約 7.9 MB → 約 1.5 MB 前後）し、エディタの視認性を高める。

## 2. ゴール / 対象外

### ゴール

- すべてのユーザー向け UI 文言（[src/app/messages.ts](../../../src/app/messages.ts) / [src/app/authErrors.ts](../../../src/app/authErrors.ts)）を、ステッカー UI に合うフレンドリーな英語に置き換える。
- 用語は **Sign in / Sign out** に統一し、件数表示（`loaded(n)`）は単数・複数を正しく出し分ける。
- HTML の `lang` 属性を `"en"` にする（`src/app/index.html`, `preview/index.html`）。
- 同梱フォントを `@fontsource/zen-maru-gothic` から `@fontsource/nunito`（UI・図）と `@fontsource/jetbrains-mono`（エディタ）に差し替え、両フォントの SIL OFL 1.1 ライセンスファイルを `dist/licenses/` に同梱する。
- トークン（`src/ui/tokens.ts`）に `--mm-font-mono` を追加し、エディタ（`src/editor/Editor.module.css`）のみ等幅フォントを適用する。
- 開発用プレビューページ（`src/dev/Preview.tsx`, `src/dev/AppSamples.tsx`）、ユニットテスト、`CLAUDE.md` を新仕様に合わせて更新する。

### 対象外

- 多言語対応（i18n 仕組みの導入、`_locales/` の追加）。英語オンリーとする。
- `manifest.json` の変更（すでに英語で記述されているため不要）。
- 日付フォーマット（`src/app/formatDate.ts` の `YYYY/MM/DD HH:MM`）の変更。米国式・欧州式の曖昧さがなく並び順も自然なため維持する。
- 新機能の追加（保存・削除・設定画面など）。

## 3. フォント・トークン・ビルド設計

### 3.1 パッケージ構成

- 削除: `@fontsource/zen-maru-gothic`
- 追加:
  - `@fontsource/nunito`（weights `500`, `700` / SIL OFL 1.1）
  - `@fontsource/jetbrains-mono`（weights `500`, `700` / SIL OFL 1.1）

### 3.2 CSS インポートとトークン

- `src/ui/base.css` で以下の 4 ファイルを読み込む（`unicode-range` により必要なサブセットのみが読み込まれる）:
  - `@fontsource/nunito/500.css`
  - `@fontsource/nunito/700.css`
  - `@fontsource/jetbrains-mono/500.css`
  - `@fontsource/jetbrains-mono/700.css`
- `src/ui/tokens.ts`:
  - `FONT_FAMILY = "'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif"`（`--mm-font`）
  - `MONO_FONT_FAMILY = "'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Menlo', 'Consolas', monospace"`（`--mm-font-mono`）
  - `cssVariables()` が `--mm-font` に加えて `--mm-font-mono` を出力する。
- 日本語テキストを入力した場合も、UI・図ではシステムの丸ゴシック系へ、エディタでは等幅フォールバックへ自然につながる。

### 3.3 各領域への適用

- **UI 全体（ヘッダー・メニュー・ダイアログ・ステータスバー）**: `base.css` の `--mm-font`（Nunito）を継続使用。
- **マインドマップ図（`MindmapSvg.tsx`, `measure.ts`）**: `FONT_FAMILY`（Nunito）を継続使用。SVG 属性として直接渡す方針は変えない。
- **エディタ（`src/editor/Editor.module.css`）**: `.editor` に `font-family: var(--mm-font-mono)` を指定し、`.input`（`<textarea>`）にも `font-family: inherit` を明示する（`base.css` で `textarea` に `var(--mm-font)` が直接指定されているため、継承を上書きしないようにする）。行番号（`.gutter`）も `.editor` から継承する。
  - `src/editor/Editor.tsx` の `textMeasurer()` は `getComputedStyle(element)` からフォントを取得しているため、インデントガイド幅（`--editor-indent`）およびカーソル位置計測は自動的に `JetBrains Mono` に追従する。

### 3.4 ビルド・ライセンス・CSP

- `vite.config.ts` の `viteStaticCopy` から `ZenMaruGothic-OFL.txt` を削除し、以下 2 件を追加する:
  - `node_modules/@fontsource/nunito/LICENSE` → `dist/licenses/Nunito-OFL.txt`
  - `node_modules/@fontsource/jetbrains-mono/LICENSE` → `dist/licenses/JetBrainsMono-OFL.txt`
- `assetsInlineLimit: 0` および `manifest.json` の厳格な CSP（`style-src 'self'; font-src 'self'`）はそのまま維持する。

## 4. 英語文言の定義

### 4.1 `src/app/messages.ts`

| キー | 値 |
|---|---|
| `preparing` | `Getting things ready` |
| `signedOut` | `Sign in to open your saved mindmaps` |
| `loading` | `Loading your mindmaps` |
| `loaded(n)` | `n === 1 ? 'Loaded 1 mindmap' : \`Loaded ${n} mindmaps\`` |
| `none` | `No mindmaps yet` |
| `loadFailed` | `Could not load your mindmaps` |
| `opened(name)` | `` `Opened "${name}"` `` |
| `loggedOut` | `Signed out` |
| `historyLoading` | `Loading…` |
| `historyFailed` | `Could not load` |
| `bannerFailed` | `Something went wrong while loading. Please check your connection.` |
| `retry` | `Try again` |
| `sessionChecking` | `Checking…` |
| `sessionSignedOut` | `Not signed in` |
| `login` | `Sign in…` |
| `logout` | `Sign out` |
| `loginTitle` | `Sign in` |
| `loginLead` | `Open your saved mindmaps anytime.` |
| `email` | `Email` |
| `password` | `Password` |
| `loginSubmit` | `Sign in` |
| `loginBusy` | `Signing in…` |
| `missingCredentials` | `Please enter both your email and password.` |
| `editorPlaceholder` | `Start typing here…` |
| `mapHint` | `Type on the left and your mindmap will appear right here` |
| `editorLabel` | `Mindmap text` |
| `appName` | `Mindmap Tab` |
| `historyMenu` | `History` |
| `sessionMenu` | `Session` |
| `close` | `Close` |

### 4.2 `src/app/authErrors.ts`

| Firebase Auth エラーコード | 値 |
|---|---|
| `auth/invalid-credential` / `auth/wrong-password` / `auth/user-not-found` / `auth/invalid-email` | `Hmm, that email or password doesn't look right.` |
| `auth/too-many-requests` | `Too many attempts. Please wait a moment and try again.` |
| `auth/network-request-failed` | `Could not connect. Please check your network and try again.` |
| その他（default） | `Could not sign in. Please try again.` |

## 5. HTML・プレビュー・ドキュメント・テスト

- **HTML**: `src/app/index.html` と `preview/index.html` の `<html lang="ja">` を `<html lang="en">` に変更する。
- **プレビュー（`src/dev/Preview.tsx`, `src/dev/AppSamples.tsx`）**: サンプルマインドマップと状態ラベルを英語に更新する（日本語フォールバックの見た目確認用に 1 行だけ日本語ノードを残す）。
- **ドキュメント（`CLAUDE.md`）**: UI 文言が英語であること、同梱フォントが `Nunito`（UI・図）と `JetBrains Mono`（エディタ）であることを明記する。
- **テスト（TDD）**:
  - `src/ui/tokens.test.ts`: `FONT_FAMILY`（Nunito）、`MONO_FONT_FAMILY`（JetBrains Mono）、`--mm-font-mono` の検証。
  - `src/app/messages.test.ts`: 全文言の一致と `loaded(1)`（単数）/ `loaded(3)`（複数）の検証。
  - `src/app/authErrors.test.ts`, `src/app/appState.test.ts`, `src/app/actions.test.ts`, `src/app/AppView.test.tsx`, `src/mindmap/MindmapView.test.tsx`: 英語文言に合わせた更新。
- **確認チェックポイント**:
  - `npm test`, `npm run type-check`, `npm run lint`, `npm run build` がすべてエラー無し。
  - `dist/licenses/` に `Nunito-OFL.txt` と `JetBrainsMono-OFL.txt` があり、`ZenMaruGothic-OFL.txt` が残っていないこと。
  - `preview/index.html`（`npm run ui`）で、UI と図が `Nunito`、エディタが `JetBrains Mono` で描画され、インデントガイドと文字がずれていないこと。
