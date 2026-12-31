# 英語 UI 化とフォント構成の見直し Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mindmap Tab のすべての UI 文言をフレンドリーな英語に切り替え、同梱フォントを `Zen Maru Gothic` から `Nunito`（UI・マインドマップ図）＋ `JetBrains Mono`（エディタ）に変更する。

**Architecture:** トークン定義（`src/ui/tokens.ts`）に `--mm-font-mono` を追加してエディタ（`src/editor/Editor.module.css`）だけ等幅フォントを適用し、UI と SVG 図は `--mm-font`（`Nunito`）を使い続ける。文言は `src/app/messages.ts` と `src/app/authErrors.ts` に集約されているため、TDD でテストを先に英語化してから実装を差し替え、最後にプレビューページと `CLAUDE.md` を更新する。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server`）, CSS Modules, `@fontsource/nunito`, `@fontsource/jetbrains-mono`。

**Spec:** `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md`

## Global Constraints

- 実行時の依存は `react`, `react-dom`, `firebase`, `@fontsource/nunito`, `@fontsource/jetbrains-mono` のみ（`@fontsource/zen-maru-gothic` は削除）。
- 外部サイトからフォント・CSS・スクリプトを読み込まない。
- CSP は `style-src 'self'; font-src 'self'`、Vite は `assetsInlineLimit: 0` を維持する。
- 同梱フォントのライセンスファイル（`Nunito-OFL.txt`, `JetBrainsMono-OFL.txt`）を `dist/licenses/` に含める。
- UI 文言は英語オンリー（i18n や `_locales/` は導入しない）。用語は `Sign in` / `Sign out` に統一する。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。
- 各タスクの最後は `npm test`, `npm run type-check`, `npm run lint`（該当タスクでは `npm run build` も）がエラー無しであることを確認し、`feature/sticker-ui-foundation` にコミットする。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）には触れず、ステージもしない。

---

### Task 1: フォント差し替え、トークン更新、エディタ等幅化、ライセンス同梱

**Files:**
- Modify: `package.json`, `package-lock.json`
- Modify: `src/ui/tokens.ts`, `src/ui/tokens.test.ts`
- Modify: `src/ui/base.css`
- Modify: `src/editor/Editor.module.css`
- Modify: `vite.config.ts`

**Interfaces:**
- Produces:
  - `FONT_FAMILY = "'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif"`
  - `MONO_FONT_FAMILY = "'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Menlo', 'Consolas', monospace"`
  - `cssVariables()` に `'--mm-font': FONT_FAMILY` と `'--mm-font-mono': MONO_FONT_FAMILY` の両方を含む

- [ ] **Step 1: フォントパッケージを差し替える**

Run:
```bash
npm uninstall @fontsource/zen-maru-gothic && npm install @fontsource/nunito @fontsource/jetbrains-mono
```
Expected: `package.json` の `dependencies` から `@fontsource/zen-maru-gothic` が消え、`@fontsource/nunito` と `@fontsource/jetbrains-mono` が追加される。

- [ ] **Step 2: 失敗するテストを書く（`src/ui/tokens.test.ts`）**

`src/ui/tokens.test.ts` のインポートと期待値を以下のように更新する:
```ts
import {
  applyTokens,
  BRANCH_COLORS,
  colors,
  cssVariables,
  FONT_FAMILY,
  MONO_FONT_FAMILY,
  shape,
} from './tokens';
```
`matches the colours of spec section 5` 内:
```ts
expect(FONT_FAMILY).toBe(
  "'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif"
);
expect(MONO_FONT_FAMILY).toBe(
  "'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Menlo', 'Consolas', monospace"
);
```
`exposes every colour, shape and the font as kebab-cased css variables` 内:
```ts
expect(vars['--mm-font']).toBe(FONT_FAMILY);
expect(vars['--mm-font-mono']).toBe(MONO_FONT_FAMILY);
expect(Object.keys(vars)).toHaveLength(
  Object.keys(colors).length + Object.keys(shape).length + 2
);
```

- [ ] **Step 3: テストが失敗することを確認する**

Run: `npx vitest run src/ui/tokens.test.ts`
Expected: FAIL（`MONO_FONT_FAMILY` が未エクスポート、`FONT_FAMILY` 不一致）

- [ ] **Step 4: `tokens.ts`, `base.css`, `Editor.module.css`, `vite.config.ts` を実装する**

1. `src/ui/tokens.ts`:
```ts
export const FONT_FAMILY =
  "'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif";
export const MONO_FONT_FAMILY =
  "'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Menlo', 'Consolas', monospace";
```
`cssVariables()` を更新:
```ts
export function cssVariables(): Record<string, string> {
  const variables: Record<string, string> = {
    '--mm-font': FONT_FAMILY,
    '--mm-font-mono': MONO_FONT_FAMILY,
  };
  Object.entries(colors).forEach(([name, value]) => {
    variables[`--mm-${kebab(name)}`] = value;
  });
  Object.entries(shape).forEach(([name, value]) => {
    variables[`--mm-${kebab(name)}`] = `${value}px`;
  });
  return variables;
}
```

2. `src/ui/base.css` の先頭 2 行を以下 4 行に置換:
```css
@import '@fontsource/nunito/500.css';
@import '@fontsource/nunito/700.css';
@import '@fontsource/jetbrains-mono/500.css';
@import '@fontsource/jetbrains-mono/700.css';
```

3. `src/editor/Editor.module.css`:
- `.editor` に `font-family: var(--mm-font-mono);` を追加
- `.input` に `font-family: inherit;` を追加（`base.css` の `textarea { font-family: var(--mm-font); }` を上書きするため）

4. `vite.config.ts` の `viteStaticCopy` 内の `ZenMaruGothic-OFL.txt` を以下 2 件に置換:
```ts
        {
          // The bundled fonts' licences (SIL OFL 1.1) have to ship with them.
          src: 'node_modules/@fontsource/nunito/LICENSE',
          dest: 'licenses',
          rename: 'Nunito-OFL.txt'
        },
        {
          src: 'node_modules/@fontsource/jetbrains-mono/LICENSE',
          dest: 'licenses',
          rename: 'JetBrainsMono-OFL.txt'
        },
```

- [ ] **Step 5: テスト・型・Lint・ビルドとライセンスファイルを確認する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build && ls -la dist/licenses && du -sh dist
```
Expected:
- 全テスト PASS、type-check / lint / build エラー 0
- `dist/licenses/` に `Nunito-OFL.txt` と `JetBrainsMono-OFL.txt` のみ存在（`ZenMaruGothic-OFL.txt` は無し）
- `dist` のサイズが 7.9M から大幅に縮小している

- [ ] **Step 6: コミットする**

```bash
git add package.json package-lock.json src/ui/tokens.ts src/ui/tokens.test.ts src/ui/base.css src/editor/Editor.module.css vite.config.ts
git commit -m "Switch bundled fonts to Nunito for UI and JetBrains Mono for editor"
```

---

### Task 2: UI 文言とエラーメッセージの英語化、HTML `lang="en"` 化

**Files:**
- Modify: `src/app/messages.ts`, `src/app/messages.test.ts`
- Modify: `src/app/authErrors.ts`, `src/app/authErrors.test.ts`
- Modify: `src/app/appState.test.ts`, `src/app/actions.test.ts`, `src/app/AppView.test.tsx`, `src/mindmap/MindmapView.test.tsx`
- Modify: `src/app/index.html`, `preview/index.html`

**Interfaces:**
- Consumes: `MSG`（`src/app/messages.ts`）、`loginErrorMessage`（`src/app/authErrors.ts`）
- Produces: 仕様書セクション 4 の通りの英語文言一式（`MSG.loaded(1)` が `'Loaded 1 mindmap'`、`MSG.loaded(n)` が `` `Loaded ${n} mindmaps` ``）

- [ ] **Step 1: 失敗するテストを書く（`messages.test.ts`, `authErrors.test.ts`）**

1. `src/app/messages.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { MSG } from './messages';

describe('wording', () => {
  it('keeps every user facing string word for word', () => {
    const { loaded: loadedText, opened, ...fixed } = MSG;
    expect(loadedText(1)).toBe('Loaded 1 mindmap');
    expect(loadedText(3)).toBe('Loaded 3 mindmaps');
    expect(opened('Trip')).toBe('Opened "Trip"');
    expect(fixed).toEqual({
      preparing: 'Getting things ready',
      signedOut: 'Sign in to open your saved mindmaps',
      loading: 'Loading your mindmaps',
      none: 'No mindmaps yet',
      loadFailed: 'Could not load your mindmaps',
      loggedOut: 'Signed out',
      historyLoading: 'Loading…',
      historyFailed: 'Could not load',
      bannerFailed: 'Something went wrong while loading. Please check your connection.',
      retry: 'Try again',
      sessionChecking: 'Checking…',
      sessionSignedOut: 'Not signed in',
      login: 'Sign in…',
      logout: 'Sign out',
      loginTitle: 'Sign in',
      loginLead: 'Open your saved mindmaps anytime.',
      email: 'Email',
      password: 'Password',
      loginSubmit: 'Sign in',
      loginBusy: 'Signing in…',
      missingCredentials: 'Please enter both your email and password.',
      editorPlaceholder: 'Start typing here…',
      mapHint: 'Type on the left and your mindmap will appear right here',
      editorLabel: 'Mindmap text',
      appName: 'Mindmap Tab',
      historyMenu: 'History',
      sessionMenu: 'Session',
      close: 'Close',
    });
  });
});
```

2. `src/app/authErrors.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { loginErrorMessage } from './authErrors';

const fallback = 'Could not sign in. Please try again.';

describe('loginErrorMessage', () => {
  it.each([
    'auth/invalid-credential',
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-email',
  ])('reports wrong credentials for %s', code =>
    expect(loginErrorMessage({ code })).toBe("Hmm, that email or password doesn't look right.")
  );

  it.each([
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/network-request-failed', 'Could not connect. Please check your network and try again.'],
    ['auth/other', fallback],
  ])('maps %s', (code, message) => expect(loginErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, 'auth/wrong-password', {}])(
    'falls back when there is no error code: %s',
    error => expect(loginErrorMessage(error)).toBe(fallback)
  );

  it('reads the code of an Error object', () => {
    const error = Object.assign(new Error('x'), { code: 'auth/too-many-requests' });
    expect(loginErrorMessage(error)).toBe(
      'Too many attempts. Please wait a moment and try again.'
    );
  });
});
```

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/messages.test.ts src/app/authErrors.test.ts`
Expected: FAIL（日本語と英語の不一致）

- [ ] **Step 3: `messages.ts`, `authErrors.ts`, `index.html`, `preview/index.html` を更新する**

1. `src/app/messages.ts`:
```ts
// Every user facing string. The wording follows docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md.
export const MSG = {
  preparing: 'Getting things ready',
  signedOut: 'Sign in to open your saved mindmaps',
  loading: 'Loading your mindmaps',
  loaded: (n: number) => (n === 1 ? 'Loaded 1 mindmap' : `Loaded ${n} mindmaps`),
  none: 'No mindmaps yet',
  loadFailed: 'Could not load your mindmaps',
  opened: (name: string) => `Opened "${name}"`,
  loggedOut: 'Signed out',
  historyLoading: 'Loading…',
  historyFailed: 'Could not load',
  bannerFailed: 'Something went wrong while loading. Please check your connection.',
  retry: 'Try again',
  sessionChecking: 'Checking…',
  sessionSignedOut: 'Not signed in',
  login: 'Sign in…',
  logout: 'Sign out',
  loginTitle: 'Sign in',
  loginLead: 'Open your saved mindmaps anytime.',
  email: 'Email',
  password: 'Password',
  loginSubmit: 'Sign in',
  loginBusy: 'Signing in…',
  missingCredentials: 'Please enter both your email and password.',
  editorPlaceholder: 'Start typing here…',
  mapHint: 'Type on the left and your mindmap will appear right here',
  editorLabel: 'Mindmap text',
  appName: 'Mindmap Tab',
  historyMenu: 'History',
  sessionMenu: 'Session',
  close: 'Close',
} as const;
```

2. `src/app/authErrors.ts`:
```ts
/** Maps a Firebase Auth error to the message shown in the login dialog. */
export function loginErrorMessage(error: unknown): string {
  switch ((error as { code?: unknown } | null | undefined)?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return "Hmm, that email or password doesn't look right.";
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect. Please check your network and try again.';
    default:
      return 'Could not sign in. Please try again.';
  }
}
```

3. `src/app/index.html` と `preview/index.html`:
`<html lang="ja">` を `<html lang="en">` に変更する。

- [ ] **Step 4: 依存テスト（`appState.test.ts`, `actions.test.ts`, `AppView.test.tsx`, `MindmapView.test.tsx`）の期待文字列を英語に更新する**

- `src/app/appState.test.ts`: `'準備しています'` → `'Getting things ready'`, `'ログアウトしました'` → `'Signed out'`, `'2 件のマインドマップを読み込みました'` → `'Loaded 2 mindmaps'`, `'1 件のマインドマップを読み込みました'` → `'Loaded 1 mindmap'`, `'まだマインドマップがありません'` → `'No mindmaps yet'`, `'「Old」を開きました'` → `'Opened "Old"'`, `'「Untitled」を開きました'` → `'Opened "Untitled"'`
- `src/app/actions.test.ts`: `'何度も失敗したため、少し時間をおいてから試してください'` → `'Too many attempts. Please wait a moment and try again.'`
- `src/app/AppView.test.tsx`: すべての日本語期待文字列を `MSG` / `loginErrorMessage` の英語文言に更新（`>ログイン</button>` → `>Sign in</button>` 等も含む）
- `src/mindmap/MindmapView.test.tsx`: `HINT` を `'Type on the left and your mindmap will appear right here'` に、`'左に文字を書くと'` を `'Type on the left'` に更新

- [ ] **Step 5: チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint
```
Expected: 全テスト PASS（23 ファイル）、type-check / lint エラー 0。

- [ ] **Step 6: コミットする**

```bash
git add src/app/messages.ts src/app/messages.test.ts src/app/authErrors.ts src/app/authErrors.test.ts src/app/appState.test.ts src/app/actions.test.ts src/app/AppView.test.tsx src/mindmap/MindmapView.test.tsx src/app/index.html preview/index.html
git commit -m "Switch UI copy and auth error messages to friendly English"
```

---

### Task 3: プレビューページ英語化、`CLAUDE.md` 更新、最終確認

**Files:**
- Modify: `src/dev/AppSamples.tsx`
- Modify: `src/dev/Preview.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: Task 1 のフォントトークン、Task 2 の英語文言
- Produces: 英語化された UI プレビューページと最新の `CLAUDE.md`

- [ ] **Step 1: `src/dev/AppSamples.tsx` のサンプルマインドマップとラベルを英語に更新する**

- `ITEMS` のタイトル・本文を英語化（例: `Weekend Trip`, `Reading List`, `Next Year Goals`, `Moving Checklist`。`Weekend Trip` の中に日本語フォールバック確認用ノードを 1 行残す: `\t\t週末キャンプ (JP fallback)`）。
- `SAMPLES` の `name` を英語化（`Checking`, `Signed out (empty)`, `Signed out (with text)`, `Loading`, `Loaded`, `Empty list`, `Load failed`, `Sign-in dialog`, `Dialog error`, `Dialog submitting`）。

- [ ] **Step 2: `src/dev/Preview.tsx` のサンプルとラベルを英語に更新する**

- `NAMES`, `MANY`, `SAMPLE`, `LARGE`, `FORMATTED`, `MAPS`、セクション見出し（`Full Screen`, `Editor`, `Mindmap`, `Buttons`, `Text Fields`, `Alert Banners`, `Dialog`, `Loading Dots`, `Faces`）、ボタン・ダイアログ・ログ文言をすべて英語化（`FORMATTED` 内の 1 行に日本語フォールバック確認テキストを残す）。

- [ ] **Step 3: `CLAUDE.md` を更新する**

- 仕様書・計画への参照に `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md` を追記する。
- `Conventions` 節に、UI 文言は英語であること、同梱フォントは `Nunito`（UI・図、`--mm-font`）と `JetBrains Mono`（エディタ、`--mm-font-mono`）であることを明記する。

- [ ] **Step 4: 最終チェックポイント（テスト・型・Lint・ビルド・残存日本語スキャン）**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build && ls -la dist/licenses && du -sh dist
```
あわせて `src/app/` および `src/ui/` に意図しない日本語が残っていないことを確認する:
```bash
grep -rnP "[\p{Hiragana}\p{Katakana}\p{Han}]" src/app/ src/ui/ src/editor/ src/mindmap/ src/data/ src/settings/ src/contexts/ src/firebase/ || echo "No unexpected Japanese in app/core"
```
Expected:
- 全テスト PASS、type-check / lint / build エラー 0
- `src/app/` 等の本体コードに日本語なし（`src/mindmap/measure.test.ts` の日本語フォント読み込みテストのみ許容される場合は確認して残す）

- [ ] **Step 5: コミットする**

```bash
git add src/dev/AppSamples.tsx src/dev/Preview.tsx CLAUDE.md
git commit -m "Update preview samples and CLAUDE.md for English UI and new fonts"
```
