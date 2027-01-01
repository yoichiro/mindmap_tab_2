# Calendar View（カレンダー表示）設計

- 日付: 2027-01-01
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計:
  - `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`（10.3「カレンダー: ダイアログと、読み取り結果の木（`parent` / `source`）を使う」）
  - `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md`
  - `docs/superpowers/specs/2026-12-31-layout-menu-design.md`
- 参照元（旧版）: `../mindmap_tab`（`app/index.html` の `#calendarDialog` / `#btnCalendar` / `#footerBtnCalendar`, `app/scripts/newtab.js` の `initializeCalendar` / `renderEvents` / `createEventTitle`）

## 1. 意図

v2（`../mindmap_tab`）には、マインドマップ内の日付を含むノード（`YYYY/MM/DD` や `MM/DD`）を月カレンダーに表示する `Calendar View` があったが、jQuery + FullCalendar 依存だった。v3 では外部ライブラリを一切追加せず、ステッカー UI に合わせた自前の月カレンダーダイアログとして再構築する。

あわせて v2 から次の 4 点を改善する:

1. **クリックでエディタ該当行へジャンプ**: 閲覧専用だったイベントチップをボタンにし、クリックするとカレンダーを閉じて該当ノードの行へカーソルを移動する（`MindMap only` 表示中は自動で分割表示 `Focus on MindMap` に戻す）。
2. **`YYYY-MM-DD` 形式のサポートと実在日バリデーション**: v2 の `YYYY/M/D` / `M/D`（年省略時は今年）に加え `YYYY-MM-DD` も認識し、`2027/2/30` のような存在しない日付が別日へ繰り上がるのを防ぐ。
3. **URL 内日付の誤爆防止**: `node.source` ではなく `node.text` に対して日付を走査するため、`https://example.com/2026/01/15` のようなリンク URL 内の日付を誤って予定として拾わない。
4. **枝色・取り消し線との統一**: マインドマップ本体と同じ枝色（黄 / 緑 / 赤 / 青 / 紫）と取り消し線スタイルをイベントチップに適用する。

## 2. ゴール / 対象外 / やってはいけないこと

### ゴール

- 現在開いているマインドマップ（`parsedRoot`、`settings.filterStrikeThrough` 適用済み）から日付付きノードを抽出し、日曜始まり（Sun–Sat）の月カレンダーダイアログに表示する。
- `YYYY/M/D`、`YYYY-MM-DD`、`M/D`（年省略時は `currentYear` を補完）を実在日バリデーション付きで認識する。
- イベントチップをクリックするとダイアログを閉じ、エディタの `position` へ `jumpTo(position)` する。`layout.kind === 'mindmapOnly'` の場合は自動で `Focus on MindMap`（分割表示）へ切り替えてからジャンプする。
- `Layout` メニュー（4 プリセットの後にセパレーターを挟んで `Calendar View`）と、ステータスバー右端（4 レイアウト切替ボタングループの左隣）の独立アイコンボタンの 2 か所から開ける。
- `src/ui/Dialog.tsx` にオプショナルな `size?: 'default' | 'wide'` を追加し、共通モーダル基盤を再利用する。
- 日付抽出・月グリッド生成・枝色判定は純粋関数モジュール `src/calendar/calendar.ts` に切り出し、Node（Vitest）で完全にユニットテストする。
- テストや `AppSamples.tsx` で決定論的に日付を固定できるよう、オプショナルな `calendarToday?: CalendarDate` prop を用意する。

### 対象外

- 複数のマインドマップを横断したイベント集約。
- 週表示 / 日表示 / アジェンダ表示。
- カレンダー上でのドラッグ&ドロップによる日付変更。
- カレンダー上での予定新規作成・直接編集。
- 繰り返し予定、Google Calendar / ICS 等の外部カレンダー連携。
- 多言語対応（UI 文言・月名・曜日は英語のみ）。

### やってはいけないこと

- FullCalendar / date-fns / dayjs 等のカレンダー・日付ライブラリを追加すること。
- 新しい色トークンを追加すること（`src/ui/tokens.ts` の既存 `var(--mm-…)` のみ使用）。
- SSR 出力 HTML に `style=` 属性を出すこと（MV3 CSP `style-src 'self'` を維持する）。
- カレンダー計算ロジックを DOM や React コンポーネントに依存させること。
- 機密ファイル（`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`）や `.superpowers/` をコミットすること。

## 3. 制約

- 色と形は `src/ui/tokens.ts` のみ（CSS Modules は `var(--mm-…)` 経由で参照）。
- UI 文言は英語オンリーで `src/app/messages.ts` に集約。
- `AppView` / `CalendarDialog` はすべて props で受け取り、開閉状態は `src/app/appState.ts` で管理する。
- DOM テスト環境が無いため、日付パース・抽出・グリッド計算は純粋関数として Node（Vitest）でテストし、UI 配線はプレビューページと実機 `chrome-extension://` で確認する。
- MV3 制約（CSP `style-src 'self'; font-src 'self'`、外部コード禁止）を維持する。`manifest.json` は変更しない。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。

## 4. アプローチ

| 案 | 内容 | 良い点 | 悪い点 |
|---|---|---|---|
| **案 1（採用）: `src/calendar/` 独立モジュール ＋ `CalendarDialog.tsx` ＋ `Dialog size="wide"` ＋ `AppState.calendarOpen`** | 日付抽出・月グリッド計算を `src/calendar/calendar.ts` に切り出し、`Dialog` に `size?: 'default' \| 'wide'` を追加。`CalendarDialog` を独立コンポーネント化し、開閉状態を `AppState.calendarOpen`、表示月を `CalendarDialog` ローカル state で管理 | `src/layout/`・`src/settings/`・`AuthDialog.tsx` と設計が一貫する。`<Dialog>` の `showModal()` / Esc / `closedby` / フォーカス制御を再利用でき、バグを防げる。`AppSamples.tsx` で開いた状態を直接プレビュー可能 | `src/calendar/` ディレクトリ新設と `Dialog.tsx` への小さな `size` prop 追加が入る |
| 案 2: `src/mindmap/calendar.ts` ＋ `CalendarDialog` 内で `<dialog>` を自前実装 | `src/ui/Dialog.tsx` に触れずカレンダー専用 `<dialog>` を書く | `Dialog.tsx` の差分がゼロ | モーダル挙動（Esc / `closedby` / `::backdrop`）が二重管理になり、`mindmap/` にカレンダー計算が混ざる |
| 案 3: `calendarOpen` を `AppView` ローカル state のみで管理 | `appState.ts` を変更しない | `appState.ts` の差分がゼロ | `AppView` の props 駆動原則から外れ、`AppView.test.tsx` や `AppSamples.tsx` で開いた状態を直接テスト・プレビューしにくい |

洋一郎さんが **案 1** を選択。

## 5. 日付抽出とカレンダー計算（`src/calendar/calendar.ts`）

DOM・React に依存しない純粋関数モジュール。

### 5.1 型と定数

```ts
export interface CalendarDate {
  year: number;
  month: number; // 1..12
  day: number;   // 1..31
}

export interface CalendarMonth {
  year: number;
  month: number; // 1..12
}

export type EventAccent = 'root' | 'branch0' | 'branch1' | 'branch2' | 'branch3';

export interface CalendarEvent {
  id: string;        // `${position}:${dateKey}`
  date: CalendarDate;
  dateKey: string;   // 'YYYY-MM-DD' (zero-padded)
  title: string;
  position: number;  // editor character offset for jumpTo
  accent: EventAccent;
  allStrike: boolean;
}

export interface CalendarCell {
  date: CalendarDate;
  dateKey: string;
  inMonth: boolean;
  isToday: boolean;
  events: CalendarEvent[];
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
```

### 5.2 日付パース（`parseDateFromText`）

```ts
export function parseDateFromText(text: string, currentYear: number): CalendarDate | null
```

- 対象文字列は `node.text`（リンク URL・`**`・`~~` を除いた表示文字列）。
- 次の正規表現で左から順に走査する:
  ```ts
  const DATE_PATTERN = /(?<!\d)(?:(\d{4})\/(\d{1,2})\/(\d{1,2})|(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2}))(?!\d)/g;
  ```
- 候補ごとに `year`・`month`・`day` を取り出し（`M/D` は `year = currentYear`）、次をすべて満たす最初の候補を返す:
  - `1900 <= year <= 9999`
  - `1 <= month <= 12`
  - `1 <= day <= daysInMonth(year, month)`（うるう年を考慮：`new Date(Date.UTC(year, month, 0)).getUTCDate()` 等）
- 例: `2027/2/30` や `13/40` や `999/1/1` や `12/34/56` はスキップし、後ろに有効な日付（例 `2027/2/30 -> 2027/3/2`）があればそちらを採用する。

### 5.3 イベント抽出（`extractCalendarEvents`）

```ts
export function extractCalendarEvents(root: Node | null, currentYear: number): CalendarEvent[]
```

- `root === null` なら `[]` を返す。
- `Node.visit(root, node => ...)` の順（エディタ上の出現順、`position` 昇順）に走査し、`parseDateFromText(node.text, currentYear)` が非 null のノードを `CalendarEvent` に変換する。
- **タイトル**:
  - `node.parent === null`（ルート自身に日付がある場合）: `node.text`。
  - それ以外: ルートを除いて `node` から `parent` をさかのぼり、各 `ancestor.text` を逆順に `' '` で連結（例: `Trip` → `4/24 Flight` は `'Trip 4/24 Flight'`）。
- **取り消し線（`allStrike`）**:
  - マインドマップ本体と同じルール: 空でないトークンが 1 つ以上あり、かつそのすべてが `token.isStrikeThrough()` なら `true`。
- **枝色（`accent`）**:
  - ルート自身は `'root'`。
  - 子孫ノードは 1 段目祖先（`ancestor.parent === root`）の `root.children.indexOf(ancestor)` に対して `` `branch${index % 4}` ``（`branch0`〜`branch3`）。

### 5.4 グリッド生成・補助関数

- `todayDate(now: Date = new Date()): CalendarDate` — ローカルタイムの年・月（1..12）・日を返す。
- `formatDateKey(date: CalendarDate): string` — `YYYY-MM-DD` ゼロ埋め。
- `shiftMonth(month: CalendarMonth, delta: number): CalendarMonth` — 年またぎを正確に処理（例: `2026-12` + `1` → `2027-01`、`2027-01` + `-1` → `2026-12`）。
- `formatMonthTitle(month: CalendarMonth): string` — `${MONTH_NAMES[month.month - 1]} ${month.year}`（例: `'January 2027'`）。
- `buildMonthGrid(month: CalendarMonth, events: readonly CalendarEvent[], today: CalendarDate): CalendarCell[]`:
  - 日曜始まり（Sun–Sat）。
  - 月初が含まれる週の日曜日から、月末が含まれる週の土曜日までの最小週数（4〜6 週 = 28〜42 セル）を返す。
  - 各セルの `inMonth` は `date.year === month.year && date.month === month.month`、`isToday` は `dateKey === formatDateKey(today)`。
  - 各セルの `events` は `events` の順序（`position` 昇順）を保って `event.dateKey === cell.dateKey` で抽出する。

## 6. UI・アクセシビリティ・英語文言

### 6.1 `src/ui/Dialog.tsx` / `Dialog.module.css`

- `DialogProps` に `size?: 'default' | 'wide'` を追加（既定は `'default'`）。
- `size === 'wide'` のとき `<Card className={`${styles.panel} ${styles.panelWide}`}>` を適用:
  ```css
  .panelWide {
    display: flex;
    flex-direction: column;
    width: min(92vw, 860px);
    max-height: min(88vh, 720px);
  }
  ```
- `showModal()`、`closedby`、`onCancel`、`onClose`、`::backdrop`、`[data-autofocus]` の既存挙動をそのまま共有する。

### 6.2 入り口（2 か所）

1. **`Layout` メニュー（`src/app/AppView.tsx`）**: 既存 4 プリセットの下に `<MenuSeparator />` を挟んで `<MenuItem onSelect={onCalendarOpen}>{MSG.calendarView}</MenuItem>` を追加。
2. **ステータスバー右端（`src/app/AppView.tsx`）**: 既存の `<LayoutButtons>` グループ（`role="group" aria-label="Layout"`）の左隣に、独立したカレンダーアイコンボタン（`<button type="button" aria-label={MSG.calendarView} title={MSG.calendarView} onClick={onCalendarOpen}>`）を配置。サイズ・枠・丸角・ホバー・フォーカスリングはステータスバーのレイアウトボタンと統一する。

### 6.3 `src/app/CalendarDialog.tsx` / `CalendarDialog.module.css`

すべて `src/ui/tokens.ts` の既存 `var(--mm-…)` トークンのみで構成する（新規色トークンなし）。

- `<Dialog open={open} dismissible onClose={onClose} label={MSG.calendarView} size="wide">`
- `open` が `true` のときのみ内部 `<CalendarBody>` をマウントし、閉じて開き直すたびに表示月 state を `today` の月（`{ year: today.year, month: today.month }`）へ自然リセットする。
- **ヘッダー**:
  - 左: `<Face kind="happy" size={28} />` ＋ `<h2 className={styles.title}>{formatMonthTitle(month)}</h2>`
  - 右:
    - 前月ボタン `<`（`aria-label={MSG.calendarPrev}`）
    - `Today` ボタン（`data-autofocus` 付き。クリックで `today` の月へ戻す）
    - 翌月ボタン `>`（`aria-label={MSG.calendarNext}`）
    - 閉じるボタン `×`（`aria-label={MSG.close}`）
- **カレンダーグリッド（`overflow-y: auto`）**:
  - 7 列（`repeat(7, minmax(0, 1fr))`）、外枠 `--mm-line-card` `--mm-ink`、内側罫線 `1px` `--mm-guide`。
  - 曜日行（`Sun`〜`Sat`、背景 `--mm-hover`、太字）。
  - 当月外のセルは背景 `--mm-bg`、日付文字 `--mm-muted-text`。
  - `isToday` の日付番号は `--mm-yellow` 背景・`--mm-line-control` `--mm-ink` 枠の丸バッジで強調。
- **イベントチップ**:
  - `<button type="button" className={...} title={event.title} onClick={() => onSelectEvent(event.position)}>`
  - 1 行省略（`overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`）＋ `title` で全文ツールチップ。
  - 背景色（`allStrike === false`）:
    - `root`: `--mm-yellow`
    - `branch0`: `--mm-green`
    - `branch1`: `--mm-red`
    - `branch2`: `--mm-blue`（白文字ではなく高コントラストの `--mm-ink` を維持）
    - `branch3`: `--mm-purple`
  - `allStrike === true`: 背景 `--mm-surface`、枠 `--mm-muted-line`、文字 `--mm-muted-text`、`text-decoration: line-through`。
  - `:focus-visible` で `box-shadow: 0 0 0 var(--mm-ring-focus) var(--mm-focus)`。
- **空状態ヒント**:
  - `events.length === 0` のときのみ、グリッド下に 1 行の案内（`MSG.calendarEmptyHint`）を表示する。

### 6.4 イベントクリック時のジャンプ動作（`src/app/AppView.tsx`）

```ts
const [jumpRequest, setJumpRequest] = useState<{ position: number; seq: number } | null>(null);
```

- `onSelectEvent(position)`:
  1. `onCalendarClose()` を呼んでダイアログを閉じる。
  2. `layout.kind === 'mindmapOnly'` の場合は `onLayoutChange(presetLayout('focusMindmap'))` で分割表示へ戻す（分割表示・`Text only` ではレイアウトを維持）。
  3. `setJumpRequest(current => ({ position, seq: (current?.seq ?? 0) + 1 }))`。
- `useEffect([jumpRequest])`: `editor.current?.jumpTo(jumpRequest.position)` を呼ぶ（ダイアログのクローズ完了とレイアウト復帰後にフォーカス＆スクロールを確実に実行）。

### 6.5 追加する英語文言（`src/app/messages.ts`、5 キー）

| キー | 文言 |
|---|---|
| `calendarView` | `Calendar View` |
| `calendarPrev` | `Previous month` |
| `calendarNext` | `Next month` |
| `calendarToday` | `Today` |
| `calendarEmptyHint` | `Add dates like 2026/04/24 or 4/24 to nodes to see them here.` |

## 7. 状態遷移と配線

### 7.1 `src/app/appState.ts`

- `AppState` に `calendarOpen: boolean`（`initialState` で `false`）を追加。
- `AppAction` に `{ type: 'calendarOpened' }` と `{ type: 'calendarClosed' }` を追加。
- reducer ルール:
  - `calendarOpened`: `state.calendarOpen || state.login.open || state.deleteDialog.open` なら同じ参照を返す。そうでなければ `{ ...state, calendarOpen: true }`。
  - `calendarClosed`: `!state.calendarOpen` なら同じ参照を返す。そうでなければ `{ ...state, calendarOpen: false }`。
  - `loginOpened` / `deleteOpened` / `authResolved`: 他の遷移と同時に `calendarOpen: false` に倒す（認証・削除ダイアログやログアウト後に古いカレンダーを残さない）。

### 7.2 `AppView.tsx` / `App.tsx` / `AppSamples.tsx` / `CLAUDE.md`

- **`AppViewProps`** に追加:
  - `onCalendarOpen: () => void`
  - `onCalendarClose: () => void`
  - `calendarToday?: CalendarDate`（未指定時は `todayDate()`）
- **`AppView.tsx`**: 既存 `useMemo` の `parsedRoot` をそのまま `<CalendarDialog>` に渡す。
- **`App.tsx`**:
  - `onCalendarOpen={() => dispatch({ type: 'calendarOpened' })}`
  - `onCalendarClose={() => dispatch({ type: 'calendarClosed' })}`
- **`src/dev/AppSamples.tsx`**:
  - `SAMPLES` に 2 サンプル追加:
    - `Calendar dialog`（`calendarToday={{ year: 2026, month: 12, day: 20 }}`、`Weekend Trip` の下に複数枝色＋取り消し線＋`YYYY-MM-DD`＋`M/D` の日付ノードを含む）
    - `Calendar dialog (empty)`（空状態ヒントを確認可能）
- **`CLAUDE.md`**:
  - `Layout of src/` に `calendar/` を 1 行追記。
  - Design spec / Plan 行に本設計書と対応プランを追記。

## 8. テストと確認

### ユニットテスト（TDD / Vitest node 環境）

- `src/calendar/calendar.test.ts`:
  - `parseDateFromText`: `YYYY/M/D`, `YYYY-MM-DD`, `M/D`（年補完）、URL 内日付の非誤爆、うるう年（`2024/2/29` 有効 / `2027/2/29` 無効）、存在しない日付（`2027/2/30`, `13/40`）スキップと後続有効日付の採用、前後が数字の文字列（`12/34/56` 等）非マッチ。
  - `extractCalendarEvents`: `null` ルート、階層タイトル連結、ルート自身の日付、全取り消し線判定（`allStrike: true` / 一部のみ `false`）、枝色（`root`, `branch0..3`、`% 4` 循環）、`position` 順。
  - `buildMonthGrid`: 日曜始まり、4 週（例: 2026/02）・5 週・6 週、`inMonth` / `isToday`、同日複数イベントの順序保持。
  - `shiftMonth`: 月増減、年またぎ。
  - `formatMonthTitle` / `formatDateKey` / `todayDate`。
- `src/app/appState.test.ts`: `calendarOpened` / `calendarClosed`、二重モーダルガード（`login.open` / `deleteDialog.open`）、`loginOpened` / `deleteOpened` / `authResolved` による自動クローズ。
- `src/app/messages.test.ts`: 新規 5 キー。
- `src/ui/components.test.tsx`: `<Dialog size="wide">` に `panelWide` クラスが付き SSR HTML に `style=` が無いこと。
- `src/app/AppView.test.tsx`: `Layout` メニューの `Calendar View` 項目、ステータスバーのカレンダーボタン、`calendarOpen: true` 時の月見出し・曜日・イベントチップ（`title` 属性・枝色クラス・取り消し線クラス）・空ヒント・`style=` 属性ゼロ。

### ブラウザ・実機確認（Playwright）

- ビルドした `dist/`（unpacked `chrome-extension://`）と Vite プレビューページ:
  - `Layout > Calendar View` とステータスバーボタン双方からの開閉、`<` / `Today` / `>` 月移動、Esc / `×` クローズ。
  - イベントクリック → ダイアログ閉鎖＋エディタの該当位置へ `selectionStart` 移動（`MindMap only` からのクリック時に分割表示 `Focus on MindMap` へ自動復帰することも確認）。
  - `Settings > Strike Through Text: Hide / Show` との連動。
  - コンソールエラー 0（プレビューの既存 `/favicon.ico` 404 を除く）、ページエラー 0、CSP 違反 0。

### チェックポイント

- `npm test && npm run type-check && npm run lint && npm run build` がすべてエラー 0（lint は既知の `no-console` 23 件以下・新規警告 0）。

## 9. 実装者に任せること

- ステータスバーのカレンダーアイコン SVG の細かな形状（既存レイアウトアイコンと同じサイズ・輪郭線・トーンに合わせること）。
- `CalendarDialog.module.css` のセル余白・最小高さ・チップの文字サイズ（`src/ui/tokens.ts` のトークンのみを使うこと）。
- `CalendarDialog.tsx` 内部での小コンポーネント分割粒度。
