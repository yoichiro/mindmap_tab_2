# Settings メニュー（表示設定 4 種の変更・起動時に前回のマインドマップを開く）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ヘッダーに `Settings` メニューを足して 5 つの設定（Font Size / Wing Mode / Line Color / Strike Through Text / Open Last Mindmap at Startup）を v2 互換の `localStorage` 形式で変更できるようにし、起動時に前回のマインドマップを自動で開けるようにする。

**Architecture:** 設定の読み書きと「前回のマインドマップ」の判定は `src/settings/settings.ts` の純粋関数に置く。自動で開く権利（1 回きり）とその消え方は `src/app/appState.ts` の reducer が持ち、`App` は起動時に読んだ値を初期状態に渡すだけにする。`AppView` は `settings` と `onSettingChange` を props で受けて `Settings` メニューを描き、自動オープンは state のカウンタを合図にエディタへフォーカスする。

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2（node 環境、`react-dom/server`）, CSS Modules, `window.localStorage`。

**Spec:** `docs/superpowers/specs/2026-12-31-settings-menu-design.md`

## Global Constraints

- 新しいランタイム依存を入れない。
- 色と形は `src/ui/tokens.ts` のみ。UI 文言は英語オンリーで `src/app/messages.ts` に集約。
- `AppView` はすべて props で受け取る。状態遷移は `src/app/appState.ts`。
- ロジックはコンポーネントの外の純粋関数に置き、node でユニットテストする（DOM テスト環境は無い）。
- `localStorage` のキーと値は v2 互換: `fontSize`（`'10'`〜`'36'`）、`wingMode`（`'both'` / `'left'` / `'right'`）、`lineColorMode` / `filterStrikeThrough` / `showLastMindmapMode`（`'true'` / `'false'`）、`lastLoaded`（`created` のミリ秒の 10 進文字列）。既存の値を書き換える移行処理は入れない。
- `Strike Through Text` は Show = `filterStrikeThrough: false`、Hide = `true`。
- ユーザーデータ（Firestore の `users/{uid}/mindmaps`、`chrome.storage.local` の `contentMap`）の構造に触れない。`manifest.json` も変更しない。
- MV3 制約（CSP `style-src 'self'; font-src 'self'`、外部コード禁止）を維持する。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）には触れず、ステージもしない。ステージは明示パスで行う。
- 各タスクの最後は `npm test && npm run type-check && npm run lint`（Task 3 では `npm run build` も）がエラー無し・新しい警告無しであることを確認し、`feature/settings-menu` にコミットする。

## Review Focus

仕様が暗に含むが、放っておくとテストされない入力・状況。各行のテストは担当タスクのステップに入れてある。

1. `window.localStorage` の参照そのものが例外を投げる環境 → 既定の設定で起動し、メニュー操作は画面に反映され、`Could not save settings` が出る（Task 1 `lazyStorage`）。
2. 一覧が届く前にユーザーが書き始めた → 自動で開かず、書いた内容が残る（Task 2）。
3. `lastLoaded` が壊れた値（`'abc'`、`'0'`、負数、`'Infinity'`、空文字） → 何も開かず、エラーも出ない（Task 1 `readLastLoaded`）。
4. 同じ `created` のマインドマップが複数ある、または `created` が `0` のものがある → 一覧の先頭側を開く。`0` は「前回」として記録しない（Task 1 `pickStartupMindmap`、Task 2 `openMindmapCreated`）。
5. ログアウトして状態が初期化されたあと、もう一度ログインした → 自動オープンは再武装されない（Task 2）。

---

### Task 1: 設定の書き込みと「前回のマインドマップ」の読み書き（`src/settings/settings.ts`）

**Files:**
- Modify: `src/settings/settings.ts`, `src/settings/settings.test.ts`
- Modify（型エラーが出た箇所のみ）: `Settings` 型のオブジェクトを直接組み立てている既存ファイル（`grep -rn "filterStrikeThrough" src` で確認し、`showLastMindmap` を足す）

**Interfaces:**
- Consumes: `Mindmap`（`src/data/mindmap.ts`、型のみ import）
- Produces:
  - `Settings` に `showLastMindmap: boolean` を追加。`DEFAULT_SETTINGS.showLastMindmap = false`
  - `SETTING_KEYS: Record<keyof Settings, string>` = `{ fontSize: 'fontSize', wingMode: 'wingMode', lineColorMode: 'lineColorMode', filterStrikeThrough: 'filterStrikeThrough', showLastMindmap: 'showLastMindmapMode' }`
  - `readSettings(storage: Pick<Storage, 'getItem'>): Settings`（既存。`SETTING_KEYS` 経由で読むよう変更）
  - `writeSetting<K extends keyof Settings>(storage: Pick<Storage, 'setItem'>, key: K, value: Settings[K]): boolean`
  - `applySetting<K extends keyof Settings>(settings: Settings, key: K, value: Settings[K]): Settings`（値が同じなら**同じ参照**を返す）
  - `readLastLoaded(storage: Pick<Storage, 'getItem'>): number | null`
  - `writeLastLoaded(storage: Pick<Storage, 'setItem'>, created: number): void`
  - `pickStartupMindmap(items: readonly Mindmap[], lastLoaded: number | null, enabled: boolean): string | null`
  - `lazyStorage(resolve: () => Storage): Pick<Storage, 'getItem' | 'setItem'>`（`resolve` を各メソッドの中で呼ぶ。`resolve` の例外はそのまま投げ、読み書き関数側が握る）

- [x] **Step 1: 失敗するテストを書く（`src/settings/settings.test.ts`）**

既存テストのストレージの作り方にならう。追加するテスト:

- `readSettings`: `{ showLastMindmapMode: 'true' }` → `showLastMindmap === true`。`'false'` / 未設定 / `'1'` → `false`。プロパティ名 `showLastMindmap` のキーは読まないこと（`{ showLastMindmap: 'true' }` → `false`）。
- `writeSetting` が書く文字列（`setItem` の引数を記録して検証）:
  - `('fontSize', 24)` → `('fontSize', '24')`
  - `('wingMode', 'left')` → `('wingMode', 'left')`
  - `('lineColorMode', true)` → `('lineColorMode', 'true')`
  - `('filterStrikeThrough', false)` → `('filterStrikeThrough', 'false')`
  - `('showLastMindmap', true)` → `('showLastMindmapMode', 'true')`
  - 戻り値は `true`。`setItem` が投げるストレージでは `false`（例外は外に出ない）。
- 往復: `Map` で作ったストレージに 5 項目を `writeSetting` で書き、`readSettings` の結果が `{ fontSize: 36, wingMode: 'right', lineColorMode: true, filterStrikeThrough: true, showLastMindmap: true }` と等しい。
- `applySetting`: `applySetting(DEFAULT_SETTINGS, 'fontSize', 14)` は `DEFAULT_SETTINGS` と**同一参照**（`toBe`）。`('fontSize', 18)` は新しいオブジェクトで `fontSize === 18`、他は元のまま、元のオブジェクトは変わらない。
- `readLastLoaded`: `'1700000000000'` → `1700000000000`。未設定 / `''` / `'abc'` / `'0'` / `'-5'` / `'Infinity'` / `'NaN'` → `null`。`getItem` が投げる → `null`。キーは `lastLoaded`。
- `writeLastLoaded`: `1700000000000` → `setItem('lastLoaded', '1700000000000')`。`0` と負数と `NaN` では `setItem` を呼ばない。`setItem` が投げても例外を外に出さない。
- `pickStartupMindmap`（`items` は `{ id, content: '', created, updated: 0 }`）:
  - `[{id:'a',created:10},{id:'b',created:20}]`, `20`, `true` → `'b'`
  - 同じ一覧, `20`, `false` → `null`
  - 同じ一覧, `null`, `true` → `null`
  - 同じ一覧, `30`, `true` → `null`
  - `[]`, `20`, `true` → `null`
  - `[{id:'a',created:20},{id:'b',created:20}]`, `20`, `true` → `'a'`（先頭側）
- `lazyStorage`: `resolve` が投げる場合、`readSettings(lazyStorage(resolve))` は `DEFAULT_SETTINGS` と等しく、`readLastLoaded(...)` は `null`、`writeSetting(..., 'fontSize', 18)` は `false`、`writeLastLoaded(..., 5)` は投げない。`resolve` が正常なストレージを返す場合は `getItem` / `setItem` がそれに委譲される。`lazyStorage(resolve)` を作っただけでは `resolve` は呼ばれない。

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/settings/settings.test.ts`
Expected: FAIL（新しい関数が未定義、`showLastMindmap` が無い）

- [x] **Step 3: `src/settings/settings.ts` を実装する**

- 値の文字列化は `String(value)`（数値・真偽値・`WingMode` すべてこれで v2 と同じ文字列になる）。
- `readLastLoaded` は `Number(raw)` が有限かつ `> 0` のときだけその値。`raw` が `null` / 空文字のときは `null`（`Number('') === 0` に注意）。
- `writeLastLoaded` は `Number.isFinite(created) && created > 0` のときだけ書く。
- ファイル冒頭のコメント（「Read-only access…」）を読み書きの説明に直す。
- `Settings` に項目が増えるので、`Settings` 型のオブジェクトを直接作っている既存コード・テストがあれば `showLastMindmap` を足して型エラーを解消する。

- [x] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新しい警告無し）

- [x] **Step 5: コミットする**

```bash
git add src/settings/settings.ts src/settings/settings.test.ts  # plus any file touched only to add showLastMindmap
git commit -m "Add settings writing, last-loaded mindmap storage, and startup mindmap picking"
```

---

### Task 2: 自動で開く権利と合図（`src/app/appState.ts`）

**Files:**
- Modify: `src/app/appState.ts`, `src/app/appState.test.ts`

**Interfaces:**
- Consumes: Task 1 の `pickStartupMindmap(items, lastLoaded, enabled): string | null`
- Produces:
  - `export interface StartupOpen { lastLoaded: number | null; enabled: boolean }`
  - `AppState` に `startup: StartupOpen | null`（`null` = 権利なし・消費済み）と `autoOpens: number`（自動で開いた回数。`AppView` への合図）を追加
  - `initialState` は `startup: null`, `autoOpens: 0`
  - `createInitialState(startup: StartupOpen | null): AppState`（`{ ...initialState, startup }`）
  - `openMindmapCreated(state: AppState): number | null`（開いているマインドマップの `created`。`openId === null`、一覧が `loaded` でない、一覧に無い、`created <= 0` のときは `null`）
  - `AppAction` の追加は無し

**権利が消えるタイミング（仕様 7.2）を reducer でこう実装する:**

| アクション | `startup` の扱い |
|---|---|
| `listLoaded`（受理されたとき） | `startup !== null` かつ `openId === null` かつ `content === ''` なら `pickStartupMindmap(並べ替え後の items, startup.lastLoaded, startup.enabled)`。`id` が返れば既存の `openMindmap` と同じ結果（`openId`・`content`・ステータス `MSG.opened(name)`）にして `autoOpens + 1`。開いても開かなくても `startup: null`。受理されなかった `listLoaded` では変えない |
| `authResolved` | 変更前の `auth.kind` が `'pending'` なら維持。それ以外で state が変わる（ログイン・ログアウト・ユーザー交代）なら `null` |
| `contentChanged`（実際に内容が変わったとき） | `null` |
| `mindmapOpened` / `mindmapNewCreated` / `saveCreated` | `null` |
| `listFailed` / `listLoadStarted` / その他 | 維持 |

- [ ] **Step 1: 失敗するテストを書く（`src/app/appState.test.ts`）**

既存テストのヘルパー（認証解決済み state の作り方、`listLoaded` の投げ方）にならう。以下、`armed = createInitialState({ lastLoaded: 20, enabled: true })`、`items = [{ id: 'a', content: 'Alpha', created: 10, updated: 0 }, { id: 'b', content: 'Beta', created: 20, updated: 0 }]`、「起動」= `authResolved`（`email: null`）→ `listLoadStarted`。

- `createInitialState(x).startup` は `x`、他のフィールドは `initialState` と同じ。`initialState.startup === null`、`initialState.autoOpens === 0`。
- 起動 → `listLoaded(items)`: `openId === 'b'`、`content === 'Beta'`、`status.text === MSG.opened('Beta')`、`autoOpens === 1`、`startup === null`。
- `enabled: false` で起動 → `listLoaded(items)`: `openId === null`、`autoOpens === 0`、`status.text === MSG.loaded(2)`、`startup === null`。
- `lastLoaded: 99`（一致なし）: 開かず、`startup === null`、ステータスは `MSG.loaded(2)`。
- 起動 → `listFailed` → `listLoadStarted`（Retry）→ `listLoaded(items)`: `'b'` が開く（失敗では権利が残る）。
- **Review Focus 2**: 起動 → `contentChanged('typing')` → `listLoaded(items)`: `openId === null`、`content === 'typing'`、`autoOpens === 0`。
- 起動 → `listLoaded([])`（消費）→ `listLoadStarted` → `listLoaded(items)`: 開かない。
- 起動 → `listFailed` → `authResolved('user@example.com')` → `listLoadStarted` → `listLoaded(items)`: 開かない（認証変化で失効）。
- **Review Focus 5**: `authResolved('user@example.com')` で起動 → `listLoaded([])` → `authResolved(null)`（ログアウト）→ `authResolved('user@example.com')` → `listLoadStarted` → `listLoaded(items)`: 開かない、`autoOpens === 0`。
- 起動時の `authResolved`（`pending` → 解決）だけでは `startup` が残る（`email: null` と `email: 'user@example.com'` の両方）。
- `mindmapNewCreated`、`saveCreated`（一覧が届く前に保存が完了）、`mindmapOpened` のそれぞれで `startup === null` になる。内容が変わらない `contentChanged('')` では残る。
- `openMindmapCreated`: 上の自動オープン後の state → `20`。`initialState` → `null`。`openId` が一覧に無い → `null`。開いている項目の `created` が `0` → `null`（**Review Focus 4**）。`saveCreated` で新規が開いた state → その `item.created`。

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/appState.test.ts`
Expected: FAIL

- [ ] **Step 3: `src/app/appState.ts` を実装する**

- `signOut()` は `...initialState` を広げているので、`initialState.startup` が `null` であれば自動的に失効する。`autoOpens` はログアウトで `0` に戻ってよい（`AppView` は増えたときだけ反応する）。
- `resolveAuth` が同じ state をそのまま返す経路（変化なし）では `startup` も変えない。
- 既存の `listLoaded` のステータス（`MSG.none` / `MSG.loaded(count)`）は、自動で開かなかった場合はそのまま。

- [ ] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新しい警告無し）

- [ ] **Step 5: コミットする**

```bash
git add src/app/appState.ts src/app/appState.test.ts
git commit -m "Add one-shot startup auto-open of the last mindmap to app state"
```

---

### Task 3: `Settings` メニューと配線（`messages.ts`, `AppView.tsx`, `App.tsx`, `AppSamples.tsx`）、`CLAUDE.md`、最終確認

**Files:**
- Modify: `src/app/messages.ts`, `src/app/messages.test.ts`
- Modify: `src/app/AppView.tsx`, `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/dev/AppSamples.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes:
  - Task 1: `Settings`（`showLastMindmap` 付き）、`FONT_SIZES`、`readSettings`、`writeSetting`、`applySetting`、`readLastLoaded`、`writeLastLoaded`、`lazyStorage`
  - Task 2: `createInitialState`、`StartupOpen`、`AppState.autoOpens`、`openMindmapCreated`
  - 既存: `Menu` / `MenuHeading` / `MenuItem`（`selected` を渡すとラジオ項目）/ `MenuSeparator`、`statusNotified`
- Produces:
  - `AppViewProps.onSettingChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void`
  - `MSG` の 14 キー（下表）

| キー | 文言 |
|---|---|
| `settingsMenu` | `Settings` |
| `settingsFontSize` | `Font Size` |
| `settingsWingMode` | `Wing Mode` |
| `settingsWingBoth` | `Both` |
| `settingsWingLeft` | `Left Only` |
| `settingsWingRight` | `Right Only` |
| `settingsLineColor` | `Line Color` |
| `settingsStrikeThrough` | `Strike Through Text` |
| `settingsShowLast` | `Open Last Mindmap at Startup` |
| `settingsOn` | `On` |
| `settingsOff` | `Off` |
| `settingsShow` | `Show` |
| `settingsHide` | `Hide` |
| `settingsSaveFailed` | `Could not save settings` |

- [ ] **Step 1: 失敗するテストを書く（`src/app/messages.test.ts`, `src/app/AppView.test.tsx`）**

`messages.test.ts`: 上の 14 キーと文言を検証。

`AppView.test.tsx`（既存の `view(...)` ヘルパーにならう。`onSettingChange` は noop を渡す）:
- 既存の「`Layout` と `Settings` は描画されない」検査を、`Layout` だけ描画されないことの検査に直す。
- ヘッダーのメニューラベルが `History`, `Edit`, `Settings`, `Session` の順で現れること。
- `Settings` メニューの中身が次の順であること（見出し 5・区切り 4・項目 16。`Edit` メニューの順序テストと同じ方法で検証）:
  `Font Size` 見出し, `10`, `12`, `14`, `16`, `18`, `24`, `36`, 区切り, `Wing Mode` 見出し, `Both`, `Left Only`, `Right Only`, 区切り, `Line Color` 見出し, `On`, `Off`, 区切り, `Strike Through Text` 見出し, `Show`, `Hide`, 区切り, `Open Last Mindmap at Startup` 見出し, `On`, `Off`
- 16 項目すべてが `role="menuitemradio"` で、`disabled` が無いこと（`initialState` でも同じ）。
- `DEFAULT_SETTINGS` のとき `aria-checked="true"` なのは順に `14`, `Both`, `Off`（Line Color）, `Show`, `Off`（Open Last）の 5 つだけ。
- `{ fontSize: 36, wingMode: 'right', lineColorMode: true, filterStrikeThrough: true, showLastMindmap: true }` のとき `aria-checked="true"` なのは `36`, `Right Only`, `On`（Line Color）, `Hide`, `On`（Open Last）の 5 つだけ。

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/messages.test.ts src/app/AppView.test.tsx`
Expected: FAIL

- [ ] **Step 3: 実装する**

1. `src/app/messages.ts`: 14 キーを追加。
2. `src/app/AppView.tsx`:
   - `AppViewProps` に `onSettingChange` を追加。
   - `HistoryItems` / `SessionItems` にならって `SettingsItems({ settings, onSettingChange })` を同じファイルに作り、`Edit` メニューの直後・余白（`styles.grow`）の前に `<Menu label={MSG.settingsMenu}>` として置く。
   - 各項目は `<MenuItem selected={現在値と一致} onSelect={() => onSettingChange(key, value)}>`。`Font Size` は `FONT_SIZES` を回して数値を表示。`Strike Through Text` は `Show` → `false`、`Hide` → `true`。
   - `state.autoOpens` を合図に、`History` から開いたときと同じ動き（`editor.current?.jumpTo(0)`）をする effect を足す。`autoOpens > 0` のときだけ動かす。既存の `selections` の effect と重複させない形にまとめてよい。
3. `src/app/App.tsx`:
   - ストレージは `const storage = lazyStorage(() => window.localStorage)` をモジュールスコープに 1 つ作り、読み書きすべてに使う。
   - `const [settings, setSettings] = useState(() => readSettings(storage))`。
   - reducer の初期状態は `useReducer(reduce, undefined, () => createInitialState({ lastLoaded: readLastLoaded(storage), enabled: readSettings(storage).showLastMindmap }))`（起動時の値で固定。あとからメニューで On にしてもその場では開かない）。
   - `onSettingChange={(key, value) => { ... }}`: `applySetting(settings, key, value)` が同じ参照なら何もしない。違えば `writeSetting(storage, key, value)` を呼び、成否にかかわらず `setSettings(next)`。`false` のときだけ `dispatch({ type: 'statusNotified', text: MSG.settingsSaveFailed })`。成功時は通知しない。
   - 「前回」の記録: `const openCreated = openMindmapCreated(state)` を計算し、`useEffect(() => { if (openCreated !== null) writeLastLoaded(storage, openCreated); }, [openCreated])`。これで `History` から開いたとき・自動オープン・新規の最初の保存のすべてを 1 か所で記録する。設定が Off でも記録する。削除や `New` では `null` になるだけで、何も書かない（前の値が残る）。
4. `src/dev/AppSamples.tsx`: `DEFAULT_SETTINGS` を初期値にした state で設定を持ち、`onSettingChange={(key, value) => setSettings(current => applySetting(current, key, value))}` を渡す。`localStorage` には書かない。
5. `CLAUDE.md`:
   - Design spec / Plan の行に `docs/superpowers/specs/2026-12-31-settings-menu-design.md` と `docs/superpowers/plans/2026-12-31-settings-menu.md` を追記。
   - Layout of `src/` の `settings/` を「reads and writes user settings in `localStorage`」に。
   - 「Existing user data」に 1 行追加: 設定は `localStorage` に v2 のキーと文字列形式で保存される（`fontSize`, `wingMode`, `lineColorMode`, `filterStrikeThrough`, `showLastMindmapMode`, `lastLoaded` = 最後に開いたマインドマップの `created`）。

- [ ] **Step 4: 最終チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build
```
Expected: 全テスト PASS、type-check / lint / build すべてエラー 0、新しい警告無し。

- [ ] **Step 5: ブラウザで確認する**

- プレビューページ（`npm run ui`）: `Settings` の 5 グループを選ぶと図が即座に変わること（フォントサイズ、ウィング、線の色、取り消し線の表示/非表示）。選んだ項目に選択印が移ること。
- ビルドした `dist/`（`manifest.json` と同じ CSP ヘッダを付けて HTTP 配信、未ログイン）:
  - 設定を変えて再読み込みしても保たれ、`localStorage` に Global Constraints の形式で入っていること。
  - マインドマップを 2 つ作り、1 つ目を `History` から開く → `Open Last Mindmap at Startup` を On → 再読み込みでそのマップが開き、エディタにフォーカスがありカーソルが先頭にあること。
  - Off に戻して再読み込みすると何も開かないこと。
  - On のまま、新規マップを書いて保存 → 再読み込みでその新規マップが開くこと。
- 起動したサーバーは止める。ブラウザ確認ができない場合は、できなかったと明記して報告する。

- [ ] **Step 6: コミットする**

```bash
git add src/app/messages.ts src/app/messages.test.ts src/app/AppView.tsx src/app/AppView.test.tsx src/app/App.tsx src/dev/AppSamples.tsx CLAUDE.md
git commit -m "Add Settings menu with persisted settings and last mindmap at startup"
```
