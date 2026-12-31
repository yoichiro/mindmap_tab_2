# 新規作成・自動保存・削除・ローカル保存・ノードジャンプ 設計

- 日付: 2026-12-31
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計:
  - `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`
  - `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md`
- 参照元（旧版）: `../mindmap_tab`（`chrome_work_storage.js`, `firebase_work_storage.js`, `newtab.js`）

## 1. 意図

現在の v3 版は「ログイン・一覧読み込み・閲覧・プレビュー編集」までの土台が完成している。本設計では、実用ツールとして毎日使える核となる以下 5 機能を追加する。

1. **新規作成**（`History` → `New`）
2. **自動保存・更新**（エディタ入力の 800ms デバウンス保存）
3. **削除**（`Edit` → `Delete…` ＋ 確認ダイアログ）
4. **ブラウザ内ローカル保存**（未ログイン時に `chrome.storage.local` へ v2 互換形式で保存・読み込み）
5. **図のノードクリック → エディタの該当位置へカーソル移動**

## 2. ゴール / 対象外

### ゴール

- `MindmapStore` に `create` / `update` / `remove` を追加し、`FirestoreMindmapStore`（ログイン中）と `ChromeLocalMindmapStore`（未ログイン時）の両方で動作させる。
- 未ログイン時でも `History` の読み込み・新規作成・自動保存・切り替え・削除がすべて動作し、v2 版の `chrome.storage.local`（`contentMap` キー）の既存データをそのまま引き継ぐ。
- ヘッダーに `Edit` メニューを新設し、`Delete…`（確認ダイアログ付き）を提供する。
- `MindmapView` の `onNodeClick` と `Editor` の `jumpTo` を接続する。
- すべての新規文言をステッカー UI に合うフレンドリーな英語で `src/app/messages.ts` に集約する。

### 対象外

- Firestore のリアルタイム同期（`onSnapshot` 購読）。`MindmapStore` は将来 `subscribe?` を足せる設計に留める。
- `Edit` メニューの他項目（Bold / Strike Through / Copy 3 種 / Export PNG・JPEG）。
- `Layout` メニュー、`Settings` メニュー、Calendar View、Top Sites、How to Use、起動時に前回のマインドマップを開く機能。
- ユーザー新規登録・パスワードリセット。

## 3. データ層設計

### 3.1 `MindmapStore` インターフェース（`src/data/store.ts`）

```ts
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

### 3.2 `FirestoreMindmapStore`（`src/data/firestoreStore.ts`）

既存スキーマ `users/{uid}/mindmaps/{autoId}`（データベース ID `mindmap-tab`）を厳守する。

- `list()`: 既存の `getDocsFromServer` を維持（オフライン時に確実に失敗させるため）。
- `create(content)`: `now = Date.now()` として `addDoc(collectionRef, { content, created: now, updated: now })` を実行し、`{ id: docRef.id, content, created: now, updated: now }` を返す。
- `update(id, content)`: `now = Date.now()` として `updateDoc(doc(db, 'users', userId, 'mindmaps', id), { content, updated: now })` を実行し、更新後レコードを返す（`created` は Firestore 上の値を保持。呼び出し元で既存の `created` を引き継ぐため、戻り値は `{ id, content, created: 0, updated: now }` または reducer 側で既存アイテムの `created` を維持する）。
  - 曖昧さをなくすため、`update(id, content)` の戻り値は `Promise<{ updated: number }>` とし、`appState` が既存アイテムの `created` を保ったまま `content` と `updated` を更新する設計にする。
- `remove(id)`: `deleteDoc(doc(db, 'users', userId, 'mindmaps', id))` を実行する。

### 3.3 `ChromeLocalMindmapStore`（`src/data/chromeLocalStore.ts`）

未ログイン時に使用するローカルストア。v2 版（`chrome_work_storage.js`）と完全互換の `contentMap` キーを `chrome.storage.local` に読み書きする。

- ストレージ形式:
  ```json
  {
    "contentMap": {
      "1700000000000": {
        "created": 1700000000000,
        "content": "My Mindmap\n\tIdea",
        "updated": 1700000005000
      }
    }
  }
  ```
- テスト容易性のため、`chrome.storage.local` を抽象化した小さなインターフェースをコンストラクタに注入する:
  ```ts
  export interface LocalStorageArea {
    get(key: string): Promise<Record<string, unknown>>;
    set(items: Record<string, unknown>): Promise<void>;
  }
  ```
  本番では `chrome.storage.local`（Manifest V3 の Promise API）を渡し、Vitest ではインメモリのフェイクを渡す。
- `list()`: `contentMap` の各エントリを `toMindmap(id, entry)` で変換して返す（壊れたエントリがあっても落ちない）。
- `create(content)`: `now = Date.now()` を基準に、`contentMap` に既存のキーと衝突しない数値キー（衝突時は `+1`）を割り当て、`id = String(created)` として保存し `Mindmap` を返す。
- `update(id, content)`: `contentMap[id]` が存在すれば `content` と `updated: Date.now()` を更新（存在しなければ `created: now, updated: now` で作成）して保存し、`{ updated }` を返す。
- `remove(id)`: `contentMap` から `id` を削除して保存する。
- **同時書き込みの直列化**: `ChromeLocalMindmapStore` 内で読み込み→書き戻しの Promise チェーンを直列化し、連続保存・削除で `contentMap` が競合して先祖返りしないようにする。

### 3.4 ストアの選択と認証切り替え

- `auth.kind === 'signedIn'` → `FirestoreMindmapStore(db, uid)`
- `auth.kind === 'signedOut'` → `ChromeLocalMindmapStore(chromeStorageAdapter)`（`chrome.storage?.local` が無い環境ではフォールバックのインメモリストアを使い落ちないようにする）
- 認証解決時（ログイン済み・未ログインどちらも）に自動で一覧読み込みを開始する。
- ログイン・ログアウトによるストア切り替え時は、切り替え前の未保存変更があればフラッシュ（またはキャンセル）し、新しいストアの一覧を読み込む。ログイン時にローカルデータは削除しない。

## 4. 自動保存・状態遷移・レース対策

### 4.1 自動保存（デバウンス）

- エディタ変更（`contentChanged`）から **800ms デバウンス** で保存を実行する。
- **新規未保存（`openId === null`）**:
  - `content.trim() === ''` の場合は保存しない（空ドキュメントを作らない、v2 互換）。
  - 非空テキストが入力されたら `store.create(content)` を呼び、返ってきた `Mindmap` を `list.items` の先頭に追加し `openId` をその `id` に設定する。
- **既存（`openId !== null`）**:
  - `store.update(openId, content)` を呼び、`list.items` の該当要素の `content` と `updated` を更新する。
- **フラッシュ**: `History` から別マップを開く前、`New` を押す前、`Delete` を実行する前、および `visibilitychange`（hidden）/ `pagehide` 時に、待機中のデバウンスタイマーがあれば即座に保存を実行する。
- **保存中レース対策**:
  - 保存開始時の `storeToken`（認証切り替えやログアウトごとに増加）と対象 `openId` / `content` を記憶し、応答が返った時点で別ユーザー・別ストアへ切り替わっていたら結果を破棄する。
  - `create` の完了を待っている間にさらにテキストが編集された場合、`openId` を新しく採番された `id` に設定しつつ、エディタ上の最新 `content` は上書きせず、次の保存サイクルで最新内容を `update` する。

### 4.2 状態モデル（`src/app/appState.ts`）

`AppState` に以下を追加する:
- `deleteDialog: { open: boolean; busy: boolean; error: string | null }`
- `saving: boolean`（保存中のステータス表示制御用）
- `listLoadStarted` / `listLoaded` / `listFailed` は `auth.kind === 'signedIn' || auth.kind === 'signedOut'` の両方で受け付ける（`pending` の間は不可）。
- 新規アクション:
  - `mindmapNewCreated`: `openId: null`, `content: ''`, ステータスを `MSG.newCreated` に設定。
  - `saveStarted`: ステータスを `{ text: MSG.saving, busy: true }` に設定。
  - `saveCreated`: `item: Mindmap` を `list.items` に追加（重複防止・作成日時降順）、`openId` が `null` のままなら `item.id` に設定、ステータスを `MSG.saved` に設定。
  - `saveUpdated`: `id: string`, `content: string`, `updated: number` で `list.items` 内の該当レコードを更新、ステータスを `MSG.saved` に設定。
  - `saveFailed`: ステータスを `MSG.saveFailed` に設定（エディタ本文は維持）。
  - `deleteOpened`: `openId !== null` のとき確認ダイアログを開く。
  - `deleteClosed`: `busy` でなければ閉じる。
  - `deleteSubmitted`: `busy: true, error: null`。
  - `deleteSucceeded`: `id: string` を `list.items` から削除、ダイアログを閉じ、`openId: null`, `content: ''`, ステータスを `MSG.deleted(name)` に設定。
  - `deleteFailed`: `message: string` をダイアログのエラーにセットし `busy: false`。

## 5. UI・操作・英語文言

### 5.1 ヘッダーメニューと `MenuItem` の `disabled` 対応

- ヘッダーの並び: `History` | `Edit` | `Session`（左に `History`・`Edit`、右に `Session`）。
- `History`:
  - 先頭に `New`（`auth.kind !== 'pending'` で有効）
  - `MenuSeparator`
  - 保存済みマインドマップ一覧（読み込み中 / 失敗 / 0 件表示は従来通り）
- `Edit`:
  - `Delete…`（`openId === null || deleteDialog.busy` のとき `disabled`）
- `src/ui/Menu.tsx` / `src/ui/Menu.module.css` / `src/ui/menuKeys.ts`:
  - `MenuItem` に `disabled?: boolean` を追加。無効時はクリック・Enter で `onSelect` を呼ばず、メニューも閉じない。見た目は不透明度を下げて操作不可を示す。

### 5.2 削除確認ダイアログと `Button` の `danger` バリアント

- `src/ui/Button.tsx` / `src/ui/Button.module.css` に `variant?: 'default' | 'primary' | 'danger'` を追加（`danger` は背景 `var(--mm-red)`、文字 `var(--mm-ink)` または `var(--mm-surface)` — 既存のトークン `colors.red` `#FF7B7B` に `colors.ink` `#2D2A32` が高コントラストで視認性が高いため `color: var(--mm-ink)` とする）。
- 削除確認ダイアログ（`Dialog` 使用）:
  - `dismissible={!deleteDialog.busy}`
  - 見出し: `MSG.deleteTitle`（`Delete mindmap?`）
  - 本文: `MSG.deleteConfirm(mindmapName(content))`
  - エラー時: `AlertBanner` で `deleteDialog.error` を表示
  - ボタン: `Cancel`（`default`, `busy` 時は disabled）と `Delete`（`danger`, `busy` 時は `Deleting…` かつ disabled）

### 5.3 図のノードクリック → エディタのカーソル移動

- `src/app/AppView.tsx` で `MindmapView` に `onNodeClick={position => editorRef.current?.jumpTo(position)}` を渡す。
- `New` または削除完了時にも `editorRef.current?.focus()` でエディタへフォーカスを戻す。

### 5.4 追加する英語文言（`src/app/messages.ts`）

| キー | 値 |
|---|---|
| `editMenu` | `Edit` |
| `newMindmap` | `New` |
| `deleteMenu` | `Delete…` |
| `newCreated` | `Started a new mindmap` |
| `saving` | `Saving…` |
| `saved` | `Saved` |
| `saveFailed` | `Could not save your changes` |
| `deleteTitle` | `Delete mindmap?` |
| `deleteConfirm(name)` | `` `Delete "${name}"? This cannot be undone.` `` |
| `deleteCancel` | `Cancel` |
| `deleteSubmit` | `Delete` |
| `deleteBusy` | `Deleting…` |
| `deleteFailed` | `Could not delete this mindmap. Please try again.` |
| `deleted(name)` | `` `Deleted "${name}"` `` |

## 6. テスト・プレビュー・確認

- **ユニットテスト（TDD）**:
  - `src/data/chromeLocalStore.test.ts`: `contentMap` 互換読み込み、作成（ID 衝突回避含む）、更新、削除、直列化。
  - `src/data/firestoreStore.test.ts`: `create` / `update` / `remove` のモック検証（Firestore 呼び出し引数と戻り値）。
  - `src/ui/components.test.tsx`, `src/ui/menuKeys.test.ts`: `Button` の `danger` バリアント、`MenuItem` の `disabled` 振る舞い。
  - `src/app/appState.test.ts`: 未ログイン時の読み込み、新規作成、保存（作成・更新・失敗・レース）、削除ダイアログ遷移。
  - `src/app/actions.test.ts`: 自動保存デバウンス・フラッシュ・空テキスト無視・ストア切り替えキャンセル、削除アクション。
  - `src/app/messages.test.ts`, `src/app/AppView.test.tsx`: `History → New`, `Edit → Delete…`, 削除確認ダイアログ描画、`onNodeClick` の配線。
- **プレビュー（`src/dev/AppSamples.tsx`）**: `New` / `Edit → Delete…` / 削除確認ダイアログ（通常・エラー・送信中）のサンプルを追加。
- **チェックポイント**: `npm test`, `npm run type-check`, `npm run lint`, `npm run build` すべてエラー無し。
