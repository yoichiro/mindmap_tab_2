# 新規作成・自動保存・削除・ローカル保存・ノードジャンプ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mindmap Tab に新規作成（`History → New`）、800ms デバウンス自動保存、削除（`Edit → Delete…` ＋確認ダイアログ）、未ログイン時の `chrome.storage.local`（v2 `contentMap` 互換）保存、および図のノードクリック→エディタカーソル移動を追加する。

**Architecture:** `MindmapStore` を `list / create / update / remove` に拡張し、ログイン時は `FirestoreMindmapStore`、未ログイン時は `ChromeLocalMindmapStore`（書き込み直列化＋アダプタ注入で Vitest テスト可能）を切り替える。状態遷移は純粋関数 `appState.ts`、非同期保存（デバウンス・フラッシュ・レース対策）と削除は `actions.ts` に閉じ込め、`AppView` はすべて props 経由で描画しつつ `MindmapView.onNodeClick` と `Editor.jumpTo` を直結する。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server`）, CSS Modules, Firebase Web SDK 10, Chrome Extension MV3 `chrome.storage.local`。

**Spec:** `docs/superpowers/specs/2026-12-31-crud-local-storage-and-node-jump-design.md`

## Global Constraints

- 実行時の依存は `react`, `react-dom`, `firebase`, `@fontsource/nunito`, `@fontsource/jetbrains-mono` のみ。新しいランタイム依存を入れない。
- 色と形とフォントは `src/ui/tokens.ts` のみで定義し、CSS Modules は `var(--mm-…)` を使う（`danger` ボタンは `var(--mm-red)` と `var(--mm-ink)`）。
- UI 文言は英語オンリー（`src/app/messages.ts` に集約）。
- 既存の Firestore スキーマ（`users/{uid}/mindmaps/{autoId}`、データベース ID `mindmap-tab`）と v2 `chrome.storage.local` の `contentMap` 形式を壊さない。
- MV3 制約（`firebase/auth/web-extension`、`assetsInlineLimit: 0`、厳格な CSP）を維持する。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）には触れず、ステージもしない。
- 各タスクの最後は `npm test && npm run type-check && npm run lint`（Task 4 では `npm run build` も）がエラー無しであることを確認し、`feature/crud-local-storage-and-node-jump` にコミットする。

---

### Task 1: データ層（`MindmapStore`, `ChromeLocalMindmapStore`, `FirestoreMindmapStore`）

**Files:**
- Modify: `src/data/store.ts`
- Create: `src/data/chromeLocalStore.ts`, `src/data/chromeLocalStore.test.ts`
- Modify: `src/data/firestoreStore.ts`
- Create: `src/data/firestoreStore.test.ts`

**Interfaces:**
- Produces:
  - `MindmapStore` in `src/data/store.ts`:
    - `list(): Promise<Mindmap[]>`
    - `create(content: string): Promise<Mindmap>`
    - `update(id: string, content: string): Promise<{ updated: number }>`
    - `remove(id: string): Promise<void>`
  - `LocalStorageArea` & `ChromeLocalMindmapStore` & `createMemoryStorageArea()` in `src/data/chromeLocalStore.ts`
  - `FirestoreMindmapStore` implementing all 4 methods in `src/data/firestoreStore.ts`

- [ ] **Step 1: `src/data/store.ts` に `create` / `update` / `remove` を追加する**

```ts
import type { Mindmap } from './mindmap';

export interface MindmapStore {
  /** Rejects when the mindmaps cannot be read. The order is unspecified. */
  list(): Promise<Mindmap[]>;
  /** Creates a new mindmap with the given content and returns the saved record. */
  create(content: string): Promise<Mindmap>;
  /** Updates the content of an existing mindmap and returns the new updated timestamp. */
  update(id: string, content: string): Promise<{ updated: number }>;
  /** Deletes the mindmap with the given id. */
  remove(id: string): Promise<void>;
}
```

- [ ] **Step 2: 失敗するテストを書く（`src/data/chromeLocalStore.test.ts` と `src/data/firestoreStore.test.ts`）**

`src/data/chromeLocalStore.test.ts`:
- v2 形式の `contentMap`（`{ "1000": { created: 1000, content: "A", updated: 2000 } }`）を `list()` で読み込めること
- `contentMap` が無い / 壊れた値でも落ちず空配列を返すこと
- `create(content)` が数値タイムスタンプ文字列を `id` として保存し、同一ミリ秒の連続作成でも衝突回避（`+1`）してユニークな `id` を振ること
- `update(id, content)` が既存アイテムの `created` を保ったまま `content` と `updated` を更新すること
- `remove(id)` が該当キーだけ削除して他の項目を保持すること
- 並列に呼んだ `create` / `update` / `remove` が直列化され、どちらも失われないこと

`src/data/firestoreStore.test.ts`:
- `firebase/firestore` の `collection`, `doc`, `getDocsFromServer`, `addDoc`, `updateDoc`, `deleteDoc` を `vi.mock` で差し替え、`list` / `create` / `update` / `remove` が `users/{uid}/mindmaps` パスと期待フィールドで呼ばれることを検証する。

- [ ] **Step 3: テストが失敗することを確認する**

Run: `npx vitest run src/data/chromeLocalStore.test.ts src/data/firestoreStore.test.ts`
Expected: FAIL

- [ ] **Step 4: `src/data/chromeLocalStore.ts` と `src/data/firestoreStore.ts` を実装する**

`src/data/chromeLocalStore.ts`:
- `LocalStorageArea`（`get(key: string): Promise<Record<string, unknown>>`, `set(items: Record<string, unknown>): Promise<void>`）を受け取る。
- `createMemoryStorageArea()` でテスト・フォールバック用のインメモリ実装も提供する。
- `queue` Promise チェーンで全変更操作（`create`, `update`, `remove`）を直列化する。
- `now: () => number = Date.now` を任意注入可能にしてテストを決定論的にする。

`src/data/firestoreStore.ts`:
- `create(content)`: `addDoc(collection(this.db, 'users', this.userId, 'mindmaps'), { content, created: now, updated: now })` → `{ id: ref.id, content, created: now, updated: now }`
- `update(id, content)`: `updateDoc(doc(this.db, 'users', this.userId, 'mindmaps', id), { content, updated: now })` → `{ updated: now }`
- `remove(id)`: `deleteDoc(doc(this.db, 'users', this.userId, 'mindmaps', id))`

- [ ] **Step 5: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors）

- [ ] **Step 6: コミットする**

```bash
git add src/data/store.ts src/data/chromeLocalStore.ts src/data/chromeLocalStore.test.ts src/data/firestoreStore.ts src/data/firestoreStore.test.ts
git commit -m "Add CRUD methods to MindmapStore with Firestore and Chrome local implementations"
```

---

### Task 2: UI 部品拡張（`Button` danger, `MenuItem` disabled）と英語文言追加

**Files:**
- Modify: `src/ui/Button.tsx`, `src/ui/Button.module.css`
- Modify: `src/ui/Menu.tsx`, `src/ui/Menu.module.css`
- Modify: `src/ui/components.test.tsx`
- Modify: `src/app/messages.ts`, `src/app/messages.test.ts`

**Interfaces:**
- Produces:
  - `Button`: `variant?: 'default' | 'primary' | 'danger'`
  - `MenuItem`: `disabled?: boolean`
  - `MSG` in `src/app/messages.ts`: `editMenu`, `newMindmap`, `deleteMenu`, `newCreated`, `saving`, `saved`, `saveFailed`, `deleteTitle`, `deleteConfirm(name)`, `deleteCancel`, `deleteSubmit`, `deleteBusy`, `deleteFailed`, `deleted(name)`

- [ ] **Step 1: 失敗するテストを書く（`src/ui/components.test.tsx`, `src/app/messages.test.ts`）**

- `src/ui/components.test.tsx`:
  - `<Button variant="danger">Delete</Button>` が danger クラス付きで描画されること
  - `<MenuItem disabled onSelect={...}>Delete…</MenuItem>` が `disabled` 属性付きで描画されること
- `src/app/messages.test.ts`:
  - 仕様書セクション 5.4 の全 14 キー（`deleteConfirm('Trip') === 'Delete "Trip"? This cannot be undone.'`, `deleted('Trip') === 'Deleted "Trip"'` を含む）を検証する。

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/ui/components.test.tsx src/app/messages.test.ts`
Expected: FAIL

- [ ] **Step 3: `Button`, `Menu`, `messages.ts` を実装する**

1. `src/ui/Button.tsx` / `Button.module.css`:
   - `variant?: 'default' | 'primary' | 'danger'`
   - `.danger { background: var(--mm-red); color: var(--mm-ink); }`
2. `src/ui/Menu.tsx` / `Menu.module.css`:
   - `itemsOf` のセレクタを `'[data-menu-item]:not(:disabled)'` に変更（キーボード移動・初期フォーカスが無効項目をスキップ）。
   - `MenuItem` に `disabled?: boolean` を追加。`disabled` を `<button>` に渡し、`onPointerMove` と `onClick` で `if (disabled) return;` をガード。
   - `.item:disabled { opacity: 0.4; cursor: default; }`
3. `src/app/messages.ts`:
   - 仕様書セクション 5.4 の 14 キーを追加する。

- [ ] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors）

- [ ] **Step 5: コミットする**

```bash
git add src/ui/Button.tsx src/ui/Button.module.css src/ui/Menu.tsx src/ui/Menu.module.css src/ui/components.test.tsx src/app/messages.ts src/app/messages.test.ts
git commit -m "Add danger button, disabled menu item, and CRUD UI messages"
```

---

### Task 3: 状態遷移（`appState.ts`）と非同期アクション・自動保存（`actions.ts`）

**Files:**
- Modify: `src/app/appState.ts`, `src/app/appState.test.ts`
- Modify: `src/app/actions.ts`, `src/app/actions.test.ts`

**Interfaces:**
- Consumes: `MindmapStore`（Task 1）, `MSG`（Task 2）
- Produces:
  - `DeleteDialogState` & `AppState`（`deleteDialog`, `saving` 追加）
  - `AppAction`（`mindmapNewCreated`, `saveStarted`, `saveCreated`, `saveUpdated`, `saveFailed`, `deleteOpened`, `deleteClosed`, `deleteSubmitted`, `deleteSucceeded`, `deleteFailed` 追加）
  - `createAutoSaver(store, dispatch, options?)` in `src/app/actions.ts`（`schedule(openId, content)`, `flush()`, `cancel()`）
  - `submitDelete(store, id, name, dispatch)` in `src/app/actions.ts`

- [ ] **Step 1: 失敗するテストを書く（`src/app/appState.test.ts`, `src/app/actions.test.ts`）**

`src/app/appState.test.ts`:
- `auth.kind === 'signedOut'` でも `listLoadStarted` / `listLoaded` / `listFailed` が動作すること
- `mindmapNewCreated`: `openId` が `null`、`content` が `''`、ステータスが `MSG.newCreated` になること
- `saveStarted` / `saveCreated` / `saveUpdated` / `saveFailed`:
  - `saveCreated` が新規アイテムを `list.items` へ作成日時降順で追加し、`openId === null` なら `openId` をセットすること（すでに別の `openId` が開かれていたら `openId` は上書きしない）
  - `saveUpdated` が該当 `id` の `content` と `updated` のみ更新し `created` を維持すること
  - `saveFailed` がエディタ本文を維持したままステータスを `MSG.saveFailed` にすること
- `deleteOpened` / `deleteClosed` / `deleteSubmitted` / `deleteSucceeded` / `deleteFailed`:
  - `openId === null` のときは `deleteOpened` を無視すること
  - `busy === true` のときは `deleteClosed` を無視すること
  - `deleteSucceeded` が対象 `id` を `list.items` から削除し、ダイアログを閉じ、`openId: null`, `content: ''`, ステータスを `MSG.deleted(name)` にすること

`src/app/actions.test.ts`:
- `createAutoSaver`（Vitest fake timers を使用）:
  - 800ms デバウンス後に 1 回だけ保存されること（連続入力は最後の 1 回にまとまる）
  - 新規（`openId === null`）で空／空白のみの場合は `create` を呼ばないこと
  - 新規で非空なら `store.create` を呼び、`saveStarted` → `saveCreated` を dispatch すること
  - `create` の完了待ち中に追加入力があった場合、採番された `id` を使って後続が `store.update` されること
  - 既存（`openId !== null`）なら `store.update` を呼び、`saveStarted` → `saveUpdated` を dispatch すること
  - `flush()` が待機中タイマーを即座に実行し、完了 Promise を返すこと
  - `cancel()` 後に完了した保存の結果は dispatch されないこと
  - 保存失敗時に `saveFailed` を dispatch すること
- `submitDelete`:
  - `deleteSubmitted` → `store.remove(id)` → 成功で `deleteSucceeded`、失敗で `deleteFailed`（`MSG.deleteFailed`）を dispatch すること

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/appState.test.ts src/app/actions.test.ts`
Expected: FAIL

- [ ] **Step 3: `src/app/appState.ts` と `src/app/actions.ts` を実装する**

- `src/app/appState.ts`:
  - `isAwaited` を `state.auth.kind !== 'pending' && state.list.kind === 'loading' && token === state.loadToken` に更新。
  - `listLoadStarted` を `state.auth.kind === 'pending'` のときのみガード。
  - `signOut` / `resolveAuth` で `deleteDialog` も閉じ、`saving: false` にリセットする。
- `src/app/actions.ts`:
  - `DEFAULT_SAVE_DELAY_MS = 800`
  - `createAutoSaver` は内部で `timer`, `pending`（`{ openId: string | null; content: string }`）, `inFlight` Promise, `resolvedId`（`create` 中に採番された最新 `id`）, `cancelled` フラグを管理し、`flush()` が進行中の保存も待機してから返る堅牢な実装にする。

- [ ] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors）

- [ ] **Step 5: コミットする**

```bash
git add src/app/appState.ts src/app/appState.test.ts src/app/actions.ts src/app/actions.test.ts
git commit -m "Add CRUD state transitions, debounced auto-save, and delete action"
```

---

### Task 4: 画面配線（`AppView.tsx`, `App.tsx`）、ノードジャンプ、プレビュー更新、最終検証

**Files:**
- Modify: `src/app/AppView.tsx`, `src/app/AppView.module.css`, `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/dev/AppSamples.tsx`

**Interfaces:**
- Consumes: Task 1 のストア、Task 2 の UI 部品・文言、Task 3 の state / actions
- Produces: 完成した CRUD・ローカル保存・ノードジャンプ対応アプリとプレビュー

- [ ] **Step 1: 失敗するテストを書く（`src/app/AppView.test.tsx`）**

- ヘッダーに `History`、`Edit`、`Session` が表示され、`Layout` / `Settings` はまだ表示されないこと
- `History` メニューの先頭に `New` があること
- `Edit` メニューに `Delete…` があり、`openId === null` のときは `disabled`、`openId !== null` のときは有効であること
- `deleteDialog.open === true` のとき確認ダイアログ（タイトル `Delete mindmap?`、対象名、`Cancel`、`Delete` ボタン）が描画され、エラー時は `AlertBanner`、送信中は `Deleting…` が表示されること
- `MindmapView` のノードクリック（`onNodeClick`）が `AppView` に配線されていること（`AppView` の `MindmapView` が `onNodeClick` を受け取りノードに `data-node-pos` / クリック可能ハンドラが付与されることを `renderToStaticMarkup` で確認）

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/AppView.test.tsx`
Expected: FAIL

- [ ] **Step 3: `src/app/AppView.tsx`, `src/app/AppView.module.css`, `src/app/App.tsx`, `src/dev/AppSamples.tsx` を実装する**

1. `src/app/AppView.tsx` & `AppView.module.css`:
   - Props に `onNewMindmap`, `onDeleteRequest`, `onDeleteClose`, `onDeleteConfirm` を追加。
   - `History` メニュー: `auth.kind !== 'pending'` のとき先頭に `<MenuItem onSelect={() => { onNewMindmap(); editorRef.current?.focus(); }}>{MSG.newMindmap}</MenuItem>` と `<MenuSeparator />` を表示。
   - `Edit` メニュー: `<Menu label={MSG.editMenu}><MenuItem disabled={state.openId === null || state.deleteDialog.busy} onSelect={onDeleteRequest}>{MSG.deleteMenu}</MenuItem></Menu>`
   - `MindmapView` に `onNodeClick={position => editorRef.current?.jumpTo(position)}` を渡す。
   - 削除確認ダイアログ（`Dialog` + `AlertBanner` + `Cancel` + `Delete` danger button）を追加。削除完了（`deleteDialog.open` が `true` → `false` かつ `openId === null`）時に `editorRef.current?.focus()`。
2. `src/app/App.tsx`:
   - `auth.kind === 'signedIn'` なら `new FirestoreMindmapStore(db, uid)`、`auth.kind === 'signedOut'` なら `new ChromeLocalMindmapStore(chromeStorageAdapter)`（`chrome.storage?.local` 不在時は `createMemoryStorageArea()`）を生成（`useMemo` で `uid` に連動）。
   - `loading === false` になったらログイン中・未ログイン問わず `listLoadStarted` を dispatch し、`loadList(store, loadToken, dispatch)` で一覧を読み込む。
   - `store` ごとに `createAutoSaver(store, dispatch)` を生成し、アンマウント／ストア切り替え時に `cancel()`。
   - `onContentChange`: `dispatch({ type: 'contentChanged', content })` ＋ `autoSaver.schedule(state.openId, content)`。
   - `onOpenMindmap` / `onNewMindmap`: 先に `void autoSaver.flush()` してから遷移。
   - `onDeleteConfirm`: 先に `await autoSaver.flush()` してから `submitDelete(store, openId, mindmapName(state.content), dispatch)`。
   - `pagehide` / `visibilitychange`（`document.visibilityState === 'hidden'`）で `void autoSaver.flush()`。
3. `src/dev/AppSamples.tsx`:
   - 新しい props を渡し、プレビュー上で `New` / `Edit → Delete…` / 削除確認ダイアログ（通常・エラー・送信中）が動くようにする。

- [ ] **Step 4: 最終チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build
```
Expected: 全テスト PASS、type-check / lint / build すべてエラー 0。

- [ ] **Step 5: コミットする**

```bash
git add src/app/AppView.tsx src/app/AppView.module.css src/app/AppView.test.tsx src/app/App.tsx src/dev/AppSamples.tsx
git commit -m "Wire Edit menu, delete dialog, local storage, auto-save, and node click jump"
```
