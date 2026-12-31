# ユーザー新規登録・パスワードリセット 設計

- 日付: 2027-01-01
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計:
  - `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`（10.3「ユーザー作成、パスワードリセット: ダイアログを足す」）
  - `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md`
- 参照元（旧版）: `../mindmap_tab`（`app/index.html` の `#loginDialog` / `#createUserDialog`, `app/scripts/newtab.js`）

## 1. 意図

v3 は既存アカウントでのサインイン・サインアウトしか持っておらず、新規ユーザーがアカウントを作成できない／パスワードを忘れたときに復旧できない。v2 にあった「新規ユーザー作成」と「パスワードリセット」を v3 のステッカー UI とアクセシビリティ基準に合わせて載せ、公開可能な認証フローを完結させる。

あわせて v2 で気になった 2 点（`Forgot password` のワンクリック即送信と、成功メッセージが赤いエラー欄に表示される点）を改善し、専用の `Reset password` モードと穏やかな送信完了バナー（`role="status"`）を設ける。

## 2. ゴール / 対象外 / やってはいけないこと

### ゴール

- 1 つの認証ダイアログ内で **`Sign in` ⇄ `Create account` ⇄ `Reset password`** の 3 モードを滑らかに切り替えられる。
- `Session` メニューの入り口は既存の `Sign in…` のままシンプルに保つ。
- モード切替時はメールアドレスを引き継ぎ、パスワード・確認用パスワードは毎回クリアする。
- `Create account` モードには確認用パスワード欄を置き、送信前に必須入力・6 文字以上・一致チェックを行う。
- `Reset password` モードはメール確認後に送信し、成功時および `auth/user-not-found` 時には同じ中立メッセージ（メール列挙防止）を `role="status"` の完了バナーで表示する。
- 既存の `AppView.tsx` の肥大化を抑えるため、3 モード認証ダイアログを `src/app/AuthDialog.tsx` に切り出す。
- 送信エラー後・モード切替後のキーボードフォーカス制御を純粋関数として定義し、ユニットテストで固定する。

### 対象外

- `Session` メニューへの `Create account…` 直接導線。
- メールアドレス確認メールの送信（`sendEmailVerification`）。
- OAuth / Google サインイン等のソーシャルログイン。
- プロフィール編集、パスワード変更（ログイン中）、アカウント削除。
- `Calendar View`、Firestore のリアルタイム同期。

### やってはいけないこと

- `firebase/auth` から値を import すること（必ず `firebase/auth/web-extension` を使う。型のみ import は可）。
- 新しいランタイム依存や新しい色トークンを追加すること（完了バナーは既存の `--mm-active-line` 等を使う）。
- SSR 出力 HTML に `style=` 属性を出すこと（MV3 CSP `style-src 'self'` を維持する）。
- 送信中（`busy`）にダイアログを閉じる・モードを切り替える・再送信すること。
- パスワードを `AppState` に保存すること（フォーム内のローカル state に留め、ダイアログを閉じたとき・モードを切り替えたときに破棄される）。
- 自動テストや Playwright 検証で本番 Firebase への実アカウント作成・実リセットメール送信を行うこと。

## 3. 制約

- 色と形は `src/ui/tokens.ts` のみ（CSS Modules は `var(--mm-…)` 経由で参照）。
- UI 文言は英語オンリーで `src/app/messages.ts` と `src/app/authErrors.ts` に集約。
- `AppView` / `AuthDialog` はすべて props で受け取る。状態遷移は `src/app/appState.ts`。
- DOM テスト環境が無いため、ロジック（エラー変換・非同期アクション・フォーカス判定・状態遷移）は純粋関数に置き、node でユニットテストする。
- MV3 制約（CSP `style-src 'self'; font-src 'self'`、外部コード禁止）を維持する。`manifest.json` は変更しない。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。

## 4. アプローチ

| 案 | 内容 | 良い点 | 悪い点 |
|---|---|---|---|
| **1. `LoginState` を 3 モード拡張し、`AuthDialog.tsx` に切り出す（採用）** | `appState.ts` の `LoginState` に `mode` と `notice` を足し、ダイアログ UI を `src/app/AuthDialog.tsx` に分離 | `CLAUDE.md` の原則（状態遷移は `appState.ts`、UI は props 駆動）に一致。`AppView.tsx` を軽く保てる。`AppSamples.tsx` で全モードを一覧プレビュー可能 | `AppViewProps` にコールバックが 3 つ増える |
| 1b. `LoginState` を拡張し、UI は `AppView.tsx` 内に置く | ファイル数を増やさない | 新規ファイルなし | すでに 700 行超の `AppView.tsx` がさらに肥大化する |
| 2. `mode` と `notice` を `AppView` ローカル state で持つ | `appState.ts` を変えない | 状態定義の変更が少ない | 遷移・`busy` ガードを node でテストできず、`AppSamples.tsx` で各モードを直接表示できない |
| 3. 3 つの別 `<Dialog>` に分ける | 画面ごとにモーダルを用意 | 各コンポーネントの props が独立 | `open`/`busy`/`error` が重複し、切替時に一瞬閉じて開き直すチラつきが出る |

洋一郎さんが**案 1** を選択。理由: 設計原則との整合・テスト容易性・`AppView.tsx` の見通し・滑らかな UX のバランスが最良。

## 5. 状態・Firebase Auth・エラー変換・アクション

### 5.1 状態モデル（`src/app/appState.ts`）

```ts
export type AuthDialogMode = 'signIn' | 'signUp' | 'reset';

export interface LoginState {
  open: boolean;
  mode: AuthDialogMode;
  busy: boolean;
  error: string | null;
  notice: string | null; // neutral confirmation banner after password reset
}
```

- `closedLogin = { open: false, mode: 'signIn', busy: false, error: null, notice: null }`
- 追加アクション（2 つのみ）:
  - `{ type: 'loginModeChanged'; mode: AuthDialogMode }`:
    - `!login.open || login.busy || login.mode === action.mode` のときはそのまま `state` を返す。
    - それ以外は `login: { open: true, mode: action.mode, busy: false, error: null, notice: null }`（`loginEmail` は維持）。
  - `{ type: 'loginNoticeShown'; message: string }`:
    - `!login.open` のときはそのまま `state` を返す。
    - それ以外は `login: { ...login, busy: false, error: null, notice: action.message }`。
- 既存アクションの更新:
  - `loginOpened`: `{ ...closedLogin, open: true }`（常に `mode: 'signIn'` で開く。`loginEmail` は従来どおり維持）。
  - `loginSubmitted`: `{ ...login, busy: true, error: null, notice: null }`。
  - `loginFailed`: `{ ...login, busy: false, error: action.message, notice: null }`。
  - `loginClosed` / `authResolved`: `closedLogin` に戻す。新規登録成功時は Firebase Auth が自動でサインイン状態となり `onAuthStateChanged` → `authResolved` が発火するため、既存のサインイン処理（ローカル `openId` クリア → Firestore 一覧読み込み）にそのまま合流する。

### 5.2 Firebase Auth（`src/firebase/auth.ts`）

- 既存の `signUpWithEmail(email, password)` をそのまま活用する。
- `firebase/auth/web-extension` から `sendPasswordResetEmail` を追加 import し、次を export する:

```ts
export const sendPasswordReset = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email);
};
```

### 5.3 エラーマッピング（`src/app/authErrors.ts`）

- 既存の `loginErrorMessage(error)` はそのまま維持する。
- 追加関数:
  - `isUserNotFoundError(error: unknown): boolean`:
    - `(error as { code?: unknown } | null | undefined)?.code === 'auth/user-not-found'`
  - `signUpErrorMessage(error: unknown): string`:
    - `'auth/email-already-in-use'` → `'An account with that email already exists.'`
    - `'auth/invalid-email'` → `'Please enter a valid email address.'`
    - `'auth/weak-password'` → `'Password must be at least 6 characters.'`
    - `'auth/too-many-requests'` → `'Too many attempts. Please wait a moment and try again.'`
    - `'auth/network-request-failed'` → `'Could not connect. Please check your network and try again.'`
    - `default` → `'Could not create your account. Please try again.'`
  - `passwordResetErrorMessage(error: unknown): string`:
    - `'auth/invalid-email'` → `'Please enter a valid email address.'`
    - `'auth/too-many-requests'` → `'Too many attempts. Please wait a moment and try again.'`
    - `'auth/network-request-failed'` → `'Could not connect. Please check your network and try again.'`
    - `default` → `'Could not send the reset email. Please try again.'`

### 5.4 非同期アクション（`src/app/actions.ts`）

- `export const MIN_PASSWORD_LENGTH = 6;`
- **`submitSignUp(email, password, confirmPassword, signUp, dispatch)`**:
  1. `const trimmed = email.trim();`
  2. `!trimmed || !password` → `dispatch({ type: 'loginFailed', message: MSG.missingCredentials })` で return。
  3. `password.length < MIN_PASSWORD_LENGTH` → `dispatch({ type: 'loginFailed', message: MSG.passwordTooShort })` で return。
  4. `password !== confirmPassword` → `dispatch({ type: 'loginFailed', message: MSG.passwordsDoNotMatch })` で return。
  5. `dispatch({ type: 'loginSubmitted' })` → `await signUp(trimmed, password)`（成功時は `authResolved` がダイアログを閉じる）。例外時は `dispatch({ type: 'loginFailed', message: signUpErrorMessage(error) })`。
- **`submitPasswordReset(email, sendReset, dispatch)`**:
  1. `const trimmed = email.trim();`
  2. `!trimmed` → `dispatch({ type: 'loginFailed', message: MSG.missingEmail })` で return。
  3. `dispatch({ type: 'loginSubmitted' })` → `await sendReset(trimmed)`。
  4. 成功時、または例外が `isUserNotFoundError(error)` のときは `dispatch({ type: 'loginNoticeShown', message: MSG.resetEmailSent })`（メール列挙防止のため同一の中立文言）。
  5. その他の例外は `dispatch({ type: 'loginFailed', message: passwordResetErrorMessage(error) })`。

既存の `submitLogin` は挙動を変えない。

## 6. UI・アクセシビリティ・フォーカス・英語文言

### 6.1 `AuthDialog`（`src/app/AuthDialog.tsx`, `src/app/AuthDialog.module.css`）

既存の `AppView.tsx` のログインダイアログと関連 CSS を切り出し、同じ `<Dialog>` 内で 3 モードを切り替える。

- 共通: 右上の `×` ボタン（`busy` 中は `disabled`）、`<Face kind="happy" size={54} />`、見出し、リード文、`<form key={login.mode} noValidate>`。
- **`<Dialog label={title}>`**: モードごとの見出しと一致させる（`Sign in` / `Create account` / `Reset password`）。
- **`key={login.mode}`**: モード切替のたびにフォームを再マウントし、`password` / `confirmPassword` のローカル state を自動リセットする（`email` は親の `loginEmail` から引き継ぐ）。

| モード | 入力欄（`autoComplete`） | 主ボタン（通常 / busy） | 下部リンク（`busy` 中は `disabled`） |
|---|---|---|---|
| `signIn` | `Email` (`username`), `Password` (`current-password`) | `Sign in` / `Signing in…` | `Forgot password?`（→ `reset`）, `Create account`（→ `signUp`） |
| `signUp` | `Email` (`username`), `Password` (`new-password`), `Confirm password` (`new-password`) | `Create account` / `Creating account…` | `Back to sign in`（→ `signIn`） |
| `reset` | `Email` (`username`) | `Send reset email` / `Sending…` | `Back to sign in`（→ `signIn`） |

- エラー表示（`login.error !== null`）: 既存の `<AlertBanner>{login.error}</AlertBanner>`（`role="alert"`）。
- リセット送信完了バナー（`login.notice !== null`）: `<div role="status" className={styles.notice}>` に `<Face kind="status" size={20} />` とメッセージを表示。スタイルは `--mm-active-line` 背景・`--mm-line-control` `--mm-ink` 枠・`--mm-radius-field` 角丸（新規色トークン不要）。
- モード切替リンク: `<button type="button" className={styles.link}>`（`--mm-link` 文字、下線ホバー、`focus-visible` で `--mm-focus` 4px リング、`disabled` 時は `opacity: 0.45`）。

### 6.2 フォーカス制御（`src/app/loginFocus.ts`）

既存の `shouldFocusPassword` を保ちつつ（または互換の形で）、モードを考慮した純粋関数を追加する:

```ts
export type AuthFocusTarget = 'email' | 'password';

/** Picks which field receives focus when a submission fails. */
export function focusTargetAfterError(
  mode: AuthDialogMode,
  wasBusy: boolean,
  busy: boolean,
  error: string | null
): AuthFocusTarget | null {
  if (!wasBusy || busy || error === null) return null;
  return mode === 'reset' ? 'email' : 'password';
}

/** Picks which field receives focus when switching dialog modes. */
export function focusTargetForMode(mode: AuthDialogMode, email: string): AuthFocusTarget {
  if (mode === 'reset' || email.trim() === '') return 'email';
  return 'password';
}
```

- フォームマウント時（モード切替直後を含む）は `focusTargetForMode(mode, email)` の結果を `initialFocus` で対象欄に渡す。
- 送信エラー復帰時は `focusTargetAfterError` の結果に従い、`input[type="email"]` または最初の `input[type="password"]` へフォーカスを戻す。
- `initialFocus` に `email` と `password` の両方が同時に `true` にならないようにする。

### 6.3 追加する英語文言（`src/app/messages.ts`、16 キー）

| キー | 文言 |
|---|---|
| `forgotPassword` | `Forgot password?` |
| `createAccountLink` | `Create account` |
| `backToSignIn` | `Back to sign in` |
| `signUpTitle` | `Create account` |
| `signUpLead` | `Sync your mindmaps across devices.` |
| `confirmPassword` | `Confirm password` |
| `signUpSubmit` | `Create account` |
| `signUpBusy` | `Creating account…` |
| `resetTitle` | `Reset password` |
| `resetLead` | `Enter your email to receive a reset link.` |
| `resetSubmit` | `Send reset email` |
| `resetBusy` | `Sending…` |
| `resetEmailSent` | `If an account exists for that email, we've sent a password reset link.` |
| `missingEmail` | `Please enter your email address.` |
| `passwordTooShort` | `Password must be at least 6 characters.` |
| `passwordsDoNotMatch` | `Passwords do not match.` |

## 7. 配線とエッジケース

- **`AppViewProps`** に 3 コールバックを追加:
  - `onLoginModeChange: (mode: AuthDialogMode) => void`
  - `onSignUpSubmit: (email: string, password: string, confirmPassword: string) => void`
  - `onPasswordResetSubmit: (email: string) => void`
- **`AppView.tsx` / `AppView.module.css`**: ログイン専用スタイル（`.close`, `.face`, `.loginTitle`, `.lead`, `.loginError`, `.submit`）と `LoginForm`・ログイン `<Dialog>` を `AuthDialog.tsx` / `AuthDialog.module.css` へ移動する。
- **`App.tsx`**:
  - `onLoginModeChange={mode => dispatch({ type: 'loginModeChanged', mode })}`
  - `onSignUpSubmit={(address, password, confirm) => void submitSignUp(address, password, confirm, signUpWithEmail, dispatch)}`
  - `onPasswordResetSubmit={address => void submitPasswordReset(address, sendPasswordReset, dispatch)}`
- **`AppSamples.tsx`**:
  - サンプルを 4 つ追加: `Create account dialog` / `Create account error` / `Reset password dialog` / `Reset email sent`。
  - ダミーの `fakeSignUp`（`'taken@example.com'` なら `auth/email-already-in-use`、それ以外はサインイン成功）と `fakeSendReset`（`'error@example.com'` なら `auth/network-request-failed`、`'unknown@example.com'` なら `auth/user-not-found`、それ以外は成功）を繋ぎ、プレビュー上で全遷移を試せるようにする。
- **エッジケース**:
  - `Reset password` 送信完了後に別のメールアドレスで再送信すると `loginSubmitted` が `notice` をクリアし、送信中 → 完了バナー表示へと綺麗に遷移する。
  - `Create account` / `Reset password` 編集中に `×` や Esc で閉じても `loginEmail` は残り、次回 `Sign in…` で開いたときは必ず `mode: 'signIn'` で開く。

## 8. テストと確認

### ユニットテスト（TDD / Vitest node 環境）

- `src/app/authErrors.test.ts`: `isUserNotFoundError`、`signUpErrorMessage`（全分岐＋default）、`passwordResetErrorMessage`（全分岐＋default、`auth/user-not-found` が default 落ちして誤露出しないことも含む）。
- `src/app/appState.test.ts`: `loginModeChanged`（通常切替・`error`/`notice` クリア・`loginEmail` 保持・閉じているとき/処理中/同一モード無視）、`loginNoticeShown`（通常・閉じているとき無視）、`loginSubmitted` での `notice` クリア、`loginFailed` での `notice` クリア、`loginOpened` が常に `mode: 'signIn'` に戻すこと。
- `src/app/actions.test.ts`: `submitSignUp`（空メール/空パスワード、空白トリム、6 文字未満、不一致、成功、エラー）、`submitPasswordReset`（空メール/空白のみ、空白トリム、成功、`auth/user-not-found` の中立化、その他エラー）。
- `src/app/loginFocus.test.ts`: `focusTargetAfterError`（`signIn`/`signUp`/`reset`・エラー無し・busy 中）、`focusTargetForMode`（メール空/入力済み × 3 モード）。
- `src/app/messages.test.ts`: 6.3 の新規 16 キー。
- `src/app/AppView.test.tsx`: 3 モードの見出し・リード・`autoComplete`・主ボタン（通常/busy）・下部リンク（busy 時 `disabled`）・`role="alert"` エラーバナー・`role="status"` 中立完了バナー・SSR HTML に `style=` 属性が無いこと。
- `src/firebase/imports.test.ts`: 既存の MV3 禁止 import 検査がそのまま通ること。

### ブラウザ・実機確認

- プレビューページ（`npm run ui`）: 3 モード切替、メール引き継ぎ＋パスワードクリア、各ダミー送信（エラー・中立完了バナー・新規登録成功）、コンソールエラー 0。
- ビルドした `dist/`（Playwright Chromium で `chrome-extension://` として読み込み）: 3 モード切替・クライアント側バリデーション（`missingEmail`, `passwordTooShort`, `passwordsDoNotMatch`）・CSP 違反 0・コンソールエラー 0・ページエラー 0。
- 手動確認（本番 Firebase への実通信は自動化しない）: 実メールでの新規アカウント作成・パスワードリセットメール受信。

### チェックポイントとドキュメント

- `npm test && npm run type-check && npm run lint && npm run build` がすべてエラー 0（lint は既知の `no-console` 23 件以下・新規警告 0）。
- `CLAUDE.md` 更新: Design spec / Plan リンクに `docs/superpowers/specs/2027-01-01-auth-signup-and-reset-design.md` と対応プランを追記。

## 9. 実装者に任せること

- `AuthDialog.tsx` 内部の 3 モードフォームコンポーネントの分割粒度（1 コンポーネント内で分岐するか、モード別の小コンポーネントにするか）。
- 下部リンクの並び・余白の微調整（`src/ui/tokens.ts` のトークンのみを使うこと）。
- `shouldFocusPassword` を残すか、既存テストの互換性を保ったまま `focusTargetAfterError` の薄いラッパーにするか。
