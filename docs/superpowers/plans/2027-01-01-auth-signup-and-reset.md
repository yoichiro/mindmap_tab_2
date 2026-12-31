# ユーザー新規登録・パスワードリセット Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1 つの認証ダイアログ内で `Sign in` ⇄ `Create account` ⇄ `Reset password` の 3 モードを切り替えられるようにし、確認用パスワード検証・メール列挙防止の中立リセット完了通知・フォーカス制御・プレビューサンプルを整備する。

**Architecture:** `src/firebase/auth.ts` に `sendPasswordReset`（`firebase/auth/web-extension`）を追加し、エラー変換（`authErrors.ts`）・文言（`messages.ts`）・状態遷移（`appState.ts`）・非同期アクション（`actions.ts`）・フォーカス判定（`loginFocus.ts`）をすべて純粋関数として node で単体テストする。ダイアログ UI は `AppView.tsx` から `src/app/AuthDialog.tsx` + `AuthDialog.module.css` へ切り出し、`<form key={login.mode}>` でモード切替時のパスワード自動クリアと、`Dialog` がすでに開いた状態でもモード切替後に適切な入力欄へフォーカスを移す mount effect を備える。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server`）, CSS Modules, Firebase Auth (`firebase/auth/web-extension`).

**Spec:** `docs/superpowers/specs/2027-01-01-auth-signup-and-reset-design.md`

## Global Constraints

- `firebase/auth` から値を import しない（必ず `firebase/auth/web-extension`。型のみ import 可）。
- 新しいランタイム依存や新しい色トークンを追加しない（完了バナーは既存の `--mm-active-line` 等を使用）。
- 色と形は `src/ui/tokens.ts` のみ。CSS Modules は `var(--mm-…)` 経由で参照する。
- UI 文言は英語オンリーで `src/app/messages.ts` と `src/app/authErrors.ts` に集約。
- `AppView` / `AuthDialog` はすべて props で受け取る。状態遷移は `src/app/appState.ts`。
- パスワードを `AppState` に保存しない（フォーム内のローカル state のみ）。
- SSR 出力 HTML に `style=` 属性を出さない（MV3 CSP `style-src 'self'; font-src 'self'` を維持）。
- 送信中（`busy`）にダイアログを閉じる・モードを切り替える・再送信することを禁止する。
- 自動テストやブラウザ検証で本番 Firebase への実アカウント作成・実リセットメール送信を行わない。
- `manifest.json` およびユーザーデータ構造（Firestore `users/{uid}/mindmaps`、`chrome.storage.local` の `contentMap`、`localStorage`）には触れない。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）には触れず、ステージもしない。ステージは明示パスで行う。
- 各タスクの最後は `npm test && npm run type-check && npm run lint`（Task 3 では `npm run build` も）がエラー 0・新しい警告 0（既知の `no-console` 警告 23 件以下）であることを確認し、`feature/auth-signup-reset` にコミットする。

## Review Focus

1. `firebase/auth/web-extension` からのみ値 import されていること（`src/firebase/imports.test.ts` が自動検証、Task 1）。
2. パスワードリセット時の `auth/user-not-found` が成功時と同一の中立完了メッセージ（`loginNoticeShown(MSG.resetEmailSent)`）になり、`passwordResetErrorMessage` でも個別エラー露出しないこと（Task 1 / Task 2）。
3. `busy` 中は `loginClosed` / `loginModeChanged` が状態遷移レベルでも無視され、UI 上も `×`・Esc・リンク・入力欄・送信ボタンが無効化されること（Task 2 / Task 3）。
4. `<form key={login.mode}>` によりモード切替時にパスワード／確認用パスワードが確実にクリアされ、`loginEmail` のみ引き継がれること（Task 3）。
5. `<Dialog>` がすでに開いている状態では `Dialog.tsx` の `useEffect([open])` が再発火しないため、モード切替時に `AuthForm` の mount effect が `focusTargetForMode(mode, email)` の入力欄へ実際にフォーカスを移すこと（初回オープン時は `Dialog` の `[data-autofocus]` と一致）（Task 3）。
6. SSR HTML に `style=` 属性が無いこと、エラーは `role="alert"`、リセット完了バナーは `role="status"` であること（Task 3）。
7. 自動検証（ユニットテストおよび Playwright）で本番 Firebase への実アカウント作成・実メール送信を一切行わないこと（Task 3）。

---

### Task 1: Firebase Auth リセット関数・エラーマッピング・英語文言

**Files:**
- Modify: `src/firebase/auth.ts`
- Modify: `src/app/authErrors.ts`
- Modify: `src/app/authErrors.test.ts`
- Modify: `src/app/messages.ts`
- Modify: `src/app/messages.test.ts`

**Interfaces:**
- Consumes: `auth`（`src/firebase/config.ts`）、`sendPasswordResetEmail`（`firebase/auth/web-extension`）
- Produces:
  - `export const sendPasswordReset: (email: string) => Promise<void>`（`src/firebase/auth.ts`）
  - `export function isUserNotFoundError(error: unknown): boolean`（`src/app/authErrors.ts`）
  - `export function signUpErrorMessage(error: unknown): string`（`src/app/authErrors.ts`）
  - `export function passwordResetErrorMessage(error: unknown): string`（`src/app/authErrors.ts`）
  - `MSG` の新規 16 キー: `forgotPassword`, `createAccountLink`, `backToSignIn`, `signUpTitle`, `signUpLead`, `confirmPassword`, `signUpSubmit`, `signUpBusy`, `resetTitle`, `resetLead`, `resetSubmit`, `resetBusy`, `resetEmailSent`, `missingEmail`, `passwordTooShort`, `passwordsDoNotMatch`

- [x] **Step 1: 失敗するテストを書く（`src/app/authErrors.test.ts`, `src/app/messages.test.ts`）**

`src/app/authErrors.test.ts` に追加（既存 import に `isUserNotFoundError`, `passwordResetErrorMessage`, `signUpErrorMessage` を追加）:
```ts
describe('isUserNotFoundError', () => {
  it('returns true only when error.code is auth/user-not-found', () => {
    expect(isUserNotFoundError({ code: 'auth/user-not-found' })).toBe(true);
    expect(
      isUserNotFoundError(Object.assign(new Error('missing'), { code: 'auth/user-not-found' }))
    ).toBe(true);
    expect(isUserNotFoundError({ code: 'auth/invalid-email' })).toBe(false);
    expect(isUserNotFoundError(null)).toBe(false);
    expect(isUserNotFoundError(undefined)).toBe(false);
    expect(isUserNotFoundError('auth/user-not-found')).toBe(false);
  });
});

describe('signUpErrorMessage', () => {
  const signUpFallback = 'Could not create your account. Please try again.';

  it.each([
    ['auth/email-already-in-use', 'An account with that email already exists.'],
    ['auth/invalid-email', 'Please enter a valid email address.'],
    ['auth/weak-password', 'Password must be at least 6 characters.'],
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/network-request-failed', 'Could not connect. Please check your network and try again.'],
    ['auth/other', signUpFallback],
  ])('maps %s', (code, message) => expect(signUpErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, {}])(
    'falls back when there is no error code: %s',
    error => expect(signUpErrorMessage(error)).toBe(signUpFallback)
  );
});

describe('passwordResetErrorMessage', () => {
  const resetFallback = 'Could not send the reset email. Please try again.';

  it.each([
    ['auth/invalid-email', 'Please enter a valid email address.'],
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/network-request-failed', 'Could not connect. Please check your network and try again.'],
    // auth/user-not-found must never expose whether the account exists.
    ['auth/user-not-found', resetFallback],
    ['auth/other', resetFallback],
  ])('maps %s', (code, message) => expect(passwordResetErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, {}])(
    'falls back when there is no error code: %s',
    error => expect(passwordResetErrorMessage(error)).toBe(resetFallback)
  );
});
```

`src/app/messages.test.ts` の `expect(fixed).toEqual({ ... })` に次の 16 キーを追加:
```ts
      forgotPassword: 'Forgot password?',
      createAccountLink: 'Create account',
      backToSignIn: 'Back to sign in',
      signUpTitle: 'Create account',
      signUpLead: 'Sync your mindmaps across devices.',
      confirmPassword: 'Confirm password',
      signUpSubmit: 'Create account',
      signUpBusy: 'Creating account…',
      resetTitle: 'Reset password',
      resetLead: 'Enter your email to receive a reset link.',
      resetSubmit: 'Send reset email',
      resetBusy: 'Sending…',
      resetEmailSent: "If an account exists for that email, we've sent a password reset link.",
      missingEmail: 'Please enter your email address.',
      passwordTooShort: 'Password must be at least 6 characters.',
      passwordsDoNotMatch: 'Passwords do not match.',
```

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/authErrors.test.ts src/app/messages.test.ts`
Expected: FAIL

- [x] **Step 3: 実装する（`src/firebase/auth.ts`, `src/app/authErrors.ts`, `src/app/messages.ts`）**

`src/firebase/auth.ts`: `firebase/auth/web-extension` の import に `sendPasswordResetEmail` を追加し、次を export:
```ts
export const sendPasswordReset = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email);
};
```

`src/app/authErrors.ts`:
```ts
function errorCode(error: unknown): unknown {
  return (error as { code?: unknown } | null | undefined)?.code;
}

/** True when Firebase reports that no account exists for the email address. */
export function isUserNotFoundError(error: unknown): boolean {
  return errorCode(error) === 'auth/user-not-found';
}

/** Maps a Firebase Auth error to the message shown in the login dialog. */
export function loginErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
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

/** Maps a Firebase Auth error to the message shown in the sign-up view. */
export function signUpErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth/email-already-in-use':
      return 'An account with that email already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect. Please check your network and try again.';
    default:
      return 'Could not create your account. Please try again.';
  }
}

/** Maps a Firebase Auth error to the message shown in the password reset view. */
export function passwordResetErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect. Please check your network and try again.';
    default:
      return 'Could not send the reset email. Please try again.';
  }
}
```

`src/app/messages.ts` の末尾（`layoutSaveFailed` の後）に上記 16 キーを追加。

- [x] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新規警告 0、`src/firebase/imports.test.ts` 通過）

- [x] **Step 5: コミットする**

```bash
git add src/firebase/auth.ts src/app/authErrors.ts src/app/authErrors.test.ts src/app/messages.ts src/app/messages.test.ts
git commit -m "Add password reset auth helper, error messages, and auth dialog copy"
```

---

### Task 2: 状態遷移・新規登録/リセットアクション・フォーカス判定

**Files:**
- Modify: `src/app/appState.ts`
- Modify: `src/app/appState.test.ts`
- Modify: `src/app/actions.ts`
- Modify: `src/app/actions.test.ts`
- Modify: `src/app/loginFocus.ts`
- Modify: `src/app/loginFocus.test.ts`

**Interfaces:**
- Consumes: Task 1 の `isUserNotFoundError`, `signUpErrorMessage`, `passwordResetErrorMessage` および `MSG` の新規キー
- Produces:
  - `export type AuthDialogMode = 'signIn' | 'signUp' | 'reset'`（`src/app/appState.ts`）
  - `LoginState` に `mode: AuthDialogMode` と `notice: string | null`
  - `AppAction` に `{ type: 'loginModeChanged'; mode: AuthDialogMode }` と `{ type: 'loginNoticeShown'; message: string }`
  - `export const MIN_PASSWORD_LENGTH = 6`（`src/app/actions.ts`）
  - `export async function submitSignUp(email: string, password: string, confirmPassword: string, signUp: (email: string, password: string) => Promise<unknown>, dispatch: Dispatch<AppAction>): Promise<void>`
  - `export async function submitPasswordReset(email: string, sendReset: (email: string) => Promise<unknown>, dispatch: Dispatch<AppAction>): Promise<void>`
  - `export type AuthFocusTarget = 'email' | 'password'`（`src/app/loginFocus.ts`）
  - `export function focusTargetAfterError(mode: AuthDialogMode, wasBusy: boolean, busy: boolean, error: string | null): AuthFocusTarget | null`
  - `export function focusTargetForMode(mode: AuthDialogMode, email: string): AuthFocusTarget`
  - 既存 `shouldFocusPassword` も後方互換のため残す（または `focusTargetAfterError('signIn', ...) === 'password'` を呼ぶ）

- [x] **Step 1: 失敗するテストを書く（`src/app/appState.test.ts`, `src/app/actions.test.ts`, `src/app/loginFocus.test.ts`）**

`src/app/appState.test.ts` に追加（既存の `reduce` / `initialState` / `signedOut` ヘルパーにならう）:
- `loginOpened` は `mode: 'signIn'`, `notice: null` で開く。
- `loginModeChanged`:
  - `signIn` → `signUp` / `reset` で `error` と `notice` をクリアし、`loginEmail` を維持する。
  - ダイアログが閉じているとき、`busy: true` のとき、同じ `mode` のときは同じ参照を返す。
- `loginNoticeShown`:
  - 開いていれば `busy: false`, `error: null`, `notice: action.message`。
  - 閉じていれば同じ参照を返す。
- `loginSubmitted` は既存の `notice` を `null` にクリアする。
- `loginFailed` は既存の `notice` を `null` にクリアする。
- `reset` / `signUp` 中に閉じて再び `loginOpened` すると `mode: 'signIn'` に戻る（`loginEmail` は維持）。

`src/app/actions.test.ts` に追加:
```ts
describe('submitSignUp', () => {
  const run = async (
    email: string,
    password: string,
    confirm: string,
    signUp = vi.fn(async () => {})
  ) => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    await submitSignUp(email, password, confirm, signUp, dispatch);
    return { dispatched: dispatch.mock.calls.map(([action]) => action), signUp };
  };

  it.each([
    ['', 'secret', 'secret'],
    ['   ', 'secret', 'secret'],
    ['a@b.c', '', ''],
  ])('asks for credentials without signing up: "%s" / "%s"', async (email, password, confirm) => {
    const { dispatched, signUp } = await run(email, password, confirm);
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.missingCredentials }]);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('rejects passwords shorter than MIN_PASSWORD_LENGTH', async () => {
    const { dispatched, signUp } = await run('a@b.c', '12345', '12345');
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.passwordTooShort }]);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('rejects mismatched password confirmation', async () => {
    const { dispatched, signUp } = await run('a@b.c', 'secret', 'other1');
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.passwordsDoNotMatch }]);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('trims email, submits, and leaves closing to authResolved', async () => {
    const { dispatched, signUp } = await run('  a@b.c  ', 'secret', 'secret');
    expect(signUp).toHaveBeenCalledWith('a@b.c', 'secret');
    expect(dispatched).toEqual([{ type: 'loginSubmitted' }]);
  });

  it('maps Firebase sign-up errors', async () => {
    const signUp = vi.fn(() => Promise.reject({ code: 'auth/email-already-in-use' }));
    const { dispatched } = await run('a@b.c', 'secret', 'secret', signUp);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'An account with that email already exists.' },
    ]);
  });
});

describe('submitPasswordReset', () => {
  const run = async (email: string, sendReset = vi.fn(async () => {})) => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    await submitPasswordReset(email, sendReset, dispatch);
    return { dispatched: dispatch.mock.calls.map(([action]) => action), sendReset };
  };

  it.each(['', '   '])('asks for an email address for "%s"', async email => {
    const { dispatched, sendReset } = await run(email);
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.missingEmail }]);
    expect(sendReset).not.toHaveBeenCalled();
  });

  it('trims email and dispatches the neutral notice on success', async () => {
    const { dispatched, sendReset } = await run('  a@b.c  ');
    expect(sendReset).toHaveBeenCalledWith('a@b.c');
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginNoticeShown', message: MSG.resetEmailSent },
    ]);
  });

  it('dispatches the same neutral notice for auth/user-not-found', async () => {
    const sendReset = vi.fn(() => Promise.reject({ code: 'auth/user-not-found' }));
    const { dispatched } = await run('nobody@b.c', sendReset);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginNoticeShown', message: MSG.resetEmailSent },
    ]);
  });

  it('maps other Firebase reset errors to loginFailed', async () => {
    const sendReset = vi.fn(() => Promise.reject({ code: 'auth/network-request-failed' }));
    const { dispatched } = await run('a@b.c', sendReset);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'Could not connect. Please check your network and try again.' },
    ]);
  });
});
```

`src/app/loginFocus.test.ts` に追加:
```ts
describe('focusTargetAfterError', () => {
  it('returns password for signIn and signUp and email for reset', () => {
    expect(focusTargetAfterError('signIn', true, false, 'wrong')).toBe('password');
    expect(focusTargetAfterError('signUp', true, false, 'taken')).toBe('password');
    expect(focusTargetAfterError('reset', true, false, 'invalid')).toBe('email');
  });

  it.each([
    ['not previously busy', false, false, 'missing'],
    ['still busy', true, true, null],
    ['ended without error', true, false, null],
  ])('returns null when %s', (_, wasBusy, busy, error) => {
    expect(focusTargetAfterError('signIn', wasBusy, busy, error)).toBeNull();
  });
});

describe('focusTargetForMode', () => {
  it.each([
    ['signIn', '', 'email'],
    ['signIn', '   ', 'email'],
    ['signIn', 'a@b.c', 'password'],
    ['signUp', '', 'email'],
    ['signUp', 'a@b.c', 'password'],
    ['reset', '', 'email'],
    ['reset', 'a@b.c', 'email'],
  ] as const)('targets %s mode with "%s" -> %s', (mode, email, expected) => {
    expect(focusTargetForMode(mode, email)).toBe(expected);
  });
});
```

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/appState.test.ts src/app/actions.test.ts src/app/loginFocus.test.ts`
Expected: FAIL

- [x] **Step 3: 実装する（`src/app/appState.ts`, `src/app/actions.ts`, `src/app/loginFocus.ts`）**

`src/app/appState.ts`:
- `export type AuthDialogMode = 'signIn' | 'signUp' | 'reset';`
- `LoginState` に `mode: AuthDialogMode;` と `notice: string | null;`
- `closedLogin`: `{ open: false, mode: 'signIn', busy: false, error: null, notice: null }`
- `AppAction` に `{ type: 'loginModeChanged'; mode: AuthDialogMode }` と `{ type: 'loginNoticeShown'; message: string }`
- reducer の `loginModeChanged` / `loginNoticeShown` を追加し、`loginOpened` / `loginClosed` / `loginSubmitted` / `loginFailed` を更新。
  ```ts
    case 'loginOpened':
      if (state.auth.kind !== 'signedOut' || login.open) return state;
      return { ...state, login: { ...closedLogin, open: true } };
    case 'loginClosed':
      if (!login.open || login.busy) return state;
      return { ...state, login: closedLogin };
    case 'loginModeChanged':
      if (!login.open || login.busy || login.mode === action.mode) return state;
      return {
        ...state,
        login: { open: true, mode: action.mode, busy: false, error: null, notice: null },
      };
    case 'loginEmailChanged':
      if (action.email === state.loginEmail) return state;
      return { ...state, loginEmail: action.email };
    case 'loginSubmitted':
      if (!login.open || login.busy) return state;
      return { ...state, login: { ...login, busy: true, error: null, notice: null } };
    case 'loginFailed':
      // Also accepted while not busy: validation fails before anything is submitted.
      if (!login.open || (!login.busy && login.error === action.message && login.notice === null)) {
        return state;
      }
      return { ...state, login: { ...login, busy: false, error: action.message, notice: null } };
    case 'loginNoticeShown':
      if (!login.open) return state;
      return { ...state, login: { ...login, busy: false, error: null, notice: action.message } };
  ```

`src/app/actions.ts`: `MIN_PASSWORD_LENGTH = 6`、`submitSignUp`、`submitPasswordReset` を Spec 5.4 どおりに追加。

`src/app/loginFocus.ts`:
```ts
import type { AuthDialogMode } from './appState';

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

/**
 * Whether the password field should take the focus. The inputs are disabled while a sign-in runs,
 * which drops the focus, so it is given back when the submission ends with an error.
 */
export function shouldFocusPassword(
  wasBusy: boolean,
  busy: boolean,
  error: string | null
): boolean {
  return focusTargetAfterError('signIn', wasBusy, busy, error) === 'password';
}
```

- [x] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新規警告 0）

- [x] **Step 5: コミットする**

```bash
git add src/app/appState.ts src/app/appState.test.ts src/app/actions.ts src/app/actions.test.ts src/app/loginFocus.ts src/app/loginFocus.test.ts
git commit -m "Add auth dialog mode state transitions, sign-up/reset actions, and focus helpers"
```

---

### Task 3: `AuthDialog` 切り出し・配線・プレビュー・`CLAUDE.md`・検証

**Files:**
- Create: `src/app/AuthDialog.tsx`
- Create: `src/app/AuthDialog.module.css`
- Modify: `src/app/AppView.tsx`
- Modify: `src/app/AppView.module.css`
- Modify: `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/dev/AppSamples.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes:
  - Task 1: `sendPasswordReset`（`src/firebase/auth.ts`）, `MSG` の新規 16 キー
  - Task 2: `AuthDialogMode`, `LoginState`, `submitSignUp`, `submitPasswordReset`, `focusTargetAfterError`, `focusTargetForMode`
  - Existing: `Dialog`, `TextField`, `Button`, `AlertBanner`, `Face`, `signUpWithEmail`, `signInWithEmail`
- Produces:
  - `AuthDialogProps` (`src/app/AuthDialog.tsx`): `{ login, email, onEmailChange, onModeChange, onClose, onLoginSubmit, onSignUpSubmit, onPasswordResetSubmit }`
  - `AppViewProps` に追加: `onLoginModeChange: (mode: AuthDialogMode) => void`, `onSignUpSubmit: (email: string, password: string, confirmPassword: string) => void`, `onPasswordResetSubmit: (email: string) => void`

- [x] **Step 1: 失敗するテストを書く（`src/app/AppView.test.tsx`）**

`view` ヘルパーに `onLoginModeChange={noop}`, `onSignUpSubmit={noop}`, `onPasswordResetSubmit={noop}` を渡し、次を追加テスト:
- `signIn` モード: 見出し `Sign in`、`aria-label="Sign in"`、`autoComplete="username"` / `"current-password"`、リンク `Forgot password?` と `Create account` が描画され、`busy` 時はリンクも `disabled`。
- `signUp` モード: 見出し `Create account`、`aria-label="Create account"`、リード `Sync your mindmaps across devices.`、入力欄 3 つ（`Email` `username`, `Password` `new-password`, `Confirm password` `new-password`）、主ボタン `Create account`（`busy` 時は `Creating account…`）、リンク `Back to sign in`。
- `reset` モード: 見出し `Reset password`、`aria-label="Reset password"`、リード `Enter your email to receive a reset link.`、入力欄は `Email` のみ（`password` 入力欄なし）、主ボタン `Send reset email`（`busy` 時は `Sending…`）、リンク `Back to sign in`。
- `reset` モードで `notice` があるとき: `role="status"` の完了バナーに `MSG.resetEmailSent` が出、赤エラー `role="alert"` は出ないこと。
- `signUp` / `reset` モードで `error` があるとき: `role="alert"` のエラーバナーが出ること。
- いずれのモードでも SSR HTML に `style=` 属性が無いこと。
- `data-autofocus` が同時に 1 つの入力欄にしか付いていないこと（`signIn` / `signUp` でメール空なら `email`、メールありなら `password`、`reset` では常に `email`）。

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/AppView.test.tsx`
Expected: FAIL

- [x] **Step 3: 実装する**

1. `src/app/AuthDialog.module.css`:
   - `AppView.module.css` から `.close`, `.face`, `.loginTitle`, `.lead`, `.loginError`, `.submit` を移動。
   - 完了バナー `.notice` とリンク `.links` / `.link` を追加（色・角丸・影・フォーカス輪はすべて `var(--mm-…)` トークンのみ使用）:
     ```css
     .notice {
       display: flex;
       align-items: center;
       gap: 10px;
       margin-top: 12px;
       padding: 9px 13px;
       border: var(--mm-line-control) solid var(--mm-ink);
       border-radius: var(--mm-radius-field);
       background: var(--mm-active-line);
       font-size: 13px;
     }

     .links {
       display: flex;
       flex-wrap: wrap;
       justify-content: center;
       gap: 8px 16px;
       margin-top: 12px;
     }

     .link {
       padding: 2px 4px;
       border: none;
       border-radius: var(--mm-radius-item);
       background: transparent;
       color: var(--mm-link);
       font: inherit;
       font-size: 12px;
       font-weight: 700;
       cursor: pointer;
     }

     .link:hover:not(:disabled) {
       text-decoration: underline;
     }

     .link:focus-visible {
       outline: none;
       box-shadow: 0 0 0 var(--mm-ring-focus) var(--mm-focus);
     }

     .link:disabled {
       opacity: 0.45;
       cursor: default;
     }
     ```
2. `src/app/AuthDialog.tsx`:
   - `AuthForm` に `key={login.mode}` を付けてマウント（切替時に `password` / `confirmPassword` のローカル state を自動リセット）。
   - `const focusTarget = focusTargetForMode(mode, email);` を計算し、`email` 欄に `initialFocus={focusTarget === 'email'}`、最初の `password` 欄に `initialFocus={focusTarget === 'password'}` を渡す。
   - **重要（モード切替時のフォーカス）**: `useRef` で `didMount` / 切替を追い、`AuthForm` の mount effect（`useEffect(..., [])`）で `form.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()` を実行する（`Dialog` がすでに開いた状態では `Dialog.tsx` の `useEffect([open])` が再発火しないため、ここで確実にフォーカスを移す）。
   - 送信エラー復帰時の `useEffect([busy, error])` で `focusTargetAfterError(mode, wasBusy.current, busy, error)` の結果に従い、`input[type="email"]` または最初の `input[type="password"]` へフォーカスを戻す。
   - 3 モードそれぞれ Spec 6.1 の表どおりに描画（見出し・リード・`autoComplete`・`AlertBanner`・`.notice`・主ボタン・`.links`）。
3. `src/app/AppView.tsx` / `src/app/AppView.module.css`:
   - `LoginForm`・ログイン `<Dialog>`・ログイン専用 CSS を削除し、`<AuthDialog ... />` に置き換える。
   - `AppViewProps` に `onLoginModeChange`, `onSignUpSubmit`, `onPasswordResetSubmit` を追加。
4. `src/app/App.tsx`:
   - `sendPasswordReset`, `signUpWithEmail`（`src/firebase/auth.ts`）と `submitPasswordReset`, `submitSignUp`（`src/app/actions.ts`）を配線。
5. `src/dev/AppSamples.tsx`:
   - `SAMPLES` に 4 サンプル追加: `Create account dialog`, `Create account error`, `Reset password dialog`, `Reset email sent`。
   - `fakeSignUp`（`taken@example.com` で `auth/email-already-in-use`、それ以外はサインイン成功）と `fakeSendReset`（`error@example.com` で `auth/network-request-failed`、`unknown@example.com` で `auth/user-not-found`、それ以外は成功）を配線。
6. `CLAUDE.md`:
   - Design spec / Plan の行に `docs/superpowers/specs/2027-01-01-auth-signup-and-reset-design.md` と `docs/superpowers/plans/2027-01-01-auth-signup-and-reset.md` を追記（それ以外は変更しない）。

- [x] **Step 4: 最終チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build
```
Expected: 全テスト PASS、type-check / lint / build すべてエラー 0、新規警告 0（既知の `no-console` 23 件以下）。

- [x] **Step 5: ブラウザと実機 `chrome-extension://` で確認する（本番 Firebase への実送信なし）**

- プレビューページ（`npm run ui`）:
  - `Sign in` ⇄ `Create account` ⇄ `Reset password` の遷移でメールが引き継がれ、パスワードがクリアされること。
  - `fakeSignUp`（`taken@example.com` エラー / その他成功）、`fakeSendReset`（`unknown@example.com` 中立完了バナー / `error@example.com` エラー / 正常成功）がすべて期待どおり動くこと。
  - コンソールエラー 0。
- 実機 `dist/`（Playwright Chromium で `chrome-extension://` 読み込み）:
  - 3 モード切替、クライアント側バリデーション（`missingEmail`, `passwordTooShort`, `passwordsDoNotMatch`）、`busy` なしのモード切替時フォーカス移動を確認。
  - **本番 Firebase への実アカウント作成・実リセットメール送信は絶対に行わないこと。**
  - コンソールエラー 0、ページエラー 0、CSP 違反 0。
- 起動したサーバーは必ず止める。

- [x] **Step 6: コミットする**

```bash
git add src/app/AuthDialog.tsx src/app/AuthDialog.module.css src/app/AppView.tsx src/app/AppView.module.css src/app/AppView.test.tsx src/app/App.tsx src/dev/AppSamples.tsx CLAUDE.md
git commit -m "Add AuthDialog for sign-up and password reset and wire into App"
```
