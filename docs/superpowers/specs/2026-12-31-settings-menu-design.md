# Settings メニュー（表示設定 4 種の変更・起動時に前回のマインドマップを開く）設計

- 日付: 2026-12-31
- 対象: `mindmap_tab_2`（Mindmap Tab、Chrome 拡張機能 Manifest V3）
- ベース設計:
  - `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`（10.3「Settings: メニューを足し、設定の口に『書く』を足す」）
  - `docs/superpowers/specs/2026-12-31-crud-local-storage-and-node-jump-design.md`
  - `docs/superpowers/specs/2026-12-31-edit-menu-copy-and-export-design.md`
- 参照元（旧版）: `../mindmap_tab`（`app/index.html` の `#configuration`, `app/scripts/newtab.js`）

## 1. 意図

v3 は図の見た目の設定（フォントサイズ・ウィングモード・線の色・取り消し線フィルタ）を `localStorage` から**読むだけ**で、変える手段が無い。v2 で設定した値は効き続けるが、v3 では誰も設定を変えられない。`Settings` メニューを足してアプリ内で設定を変えられるようにし、あわせて v2 の 5 つ目の設定「起動時に前回のマインドマップを開く」も使えるようにして、設定まわりを一度に閉じる。

## 2. ゴール / 対象外 / やってはいけないこと

### ゴール

- ヘッダーに `Settings` メニューを追加し、次の 5 項目を変更できる。
  - Font Size（10 / 12 / 14 / 16 / 18 / 24 / 36）
  - Wing Mode（Both / Left Only / Right Only）
  - Line Color（On / Off）
  - Strike Through Text（Show / Hide）
  - Open Last Mindmap at Startup（On / Off）
- 表示設定 4 種は、選んだ瞬間に図へ反映され、再読み込み後も保たれる。
- 「Open Last Mindmap at Startup」が On のとき、起動後の最初の一覧読み込みで、この PC で最後に開いていたマインドマップを自動で開く。
- v2 の `localStorage` のキーと値の形式をそのまま使い、v2 から来たユーザーの設定と「最後に開いたマインドマップ」を引き継ぐ。

### 対象外

- `Layout` メニュー、ステータスバーの切り替えボタン、Calendar View、Top Sites、How to Use。
- ユーザー新規登録・パスワードリセット。
- 設定の端末間同期（`chrome.storage.sync` や Firestore への保存）。設定も「前回のマインドマップ」も、この PC のこのブラウザプロファイルのものとする。
- 同時に開いている別タブへの即時反映（`storage` イベントの購読）。別タブは次の再読み込みで反映される。
- キーボードショートカット、ダークモード、多言語対応。
- 新しい設定項目の追加（v2 にあった 5 項目のみ）。

### やってはいけないこと

- 既存ユーザーの `localStorage` の値を書き換える移行処理を入れること。読み書きの形式を v2 に合わせるので移行は不要。
- 設定が保存できない環境（ストレージがブロックされている等）で、メニュー操作そのものを失敗させること。
- 自動で開く処理が、ユーザーがすでに書き始めた内容や自分で開いたマインドマップを上書きすること。
- ユーザーデータ（Firestore の `users/{uid}/mindmaps`、`chrome.storage.local` の `contentMap`）の構造に手を入れること。

## 3. 制約

- 新しいランタイム依存を入れない。
- 色と形は `src/ui/tokens.ts` のみ。UI 文言は英語オンリーで `src/app/messages.ts` に集約。
- `AppView` はすべて props で受け取る。状態遷移は `src/app/appState.ts`。
- DOM テスト環境が無いので、ロジックはコンポーネントの外の純粋関数に置き、node でユニットテストする。
- MV3 制約（CSP、外部コード禁止）を維持する。`manifest.json` の変更は不要（`localStorage` は権限不要）。
- コードコメントとコミットメッセージは英語（コミットメッセージは 1 行）。

## 4. アプローチ

「前回のマインドマップ」をどう覚えるかで 3 案を検討した。

| 案 | 内容 | 良い点 | 悪い点 |
|---|---|---|---|
| **1. v2 と同じ（採用）** | `localStorage.lastLoaded` にマインドマップの `created`（ミリ秒）を保存し、起動時に一覧から同じ `created` を探す | v2 の値をそのまま引き継げる。キーは 1 つ。Firestore でもローカル保存でも `created` があるので保存先を気にしない | ログイン状態を切り替えると前の保存先のマップは一覧に無く、何も開かない（空のエディタで始まるだけ） |
| 2. ドキュメント ID をアカウント別キーで保存 | `uid` ごと・ローカルごとに別キー | アカウントごとに「前回」を覚えられる | v2 の `lastLoaded` を引き継げない。キーと状態の組み合わせが増える |
| 3. 保存先そのものに記録 | Firestore / `chrome.storage.local` に「前回」を持つ | 別の PC でも同じ | ユーザーデータの構造変更・移行・ルール確認が必要。「この PC で最後に開いたもの」という期待ともずれる |

洋一郎さんが**案 1** を選択。理由: 既存データをそのまま活かせて最小で、失敗しても「何も開かない」で済む。

設定の持ち方は既存の作りから一通りに決まる（設計者の判断）: `App` が設定を状態として持ち、変更時に `localStorage` へ書いてから状態を更新する。`AppView` は今までどおり `settings` を props で受け取り、変更は新しいコールバックで上へ伝える。

## 5. 設定の読み書き（`src/settings/settings.ts`）

### 5.1 保存形式（v2 互換）

| 設定 | `Settings` のプロパティ | `localStorage` のキー | 値 | 既定 |
|---|---|---|---|---|
| Font Size | `fontSize: number` | `fontSize` | `'10'`〜`'36'`（`FONT_SIZES` のいずれか） | `14` |
| Wing Mode | `wingMode: WingMode` | `wingMode` | `'both'` / `'left'` / `'right'` | `'both'` |
| Line Color | `lineColorMode: boolean` | `lineColorMode` | `'true'` / `'false'` | `false` |
| Strike Through Text | `filterStrikeThrough: boolean` | `filterStrikeThrough` | `'true'`（Hide）/ `'false'`（Show） | `false`（Show） |
| Open Last Mindmap at Startup | `showLastMindmap: boolean`（新規） | `showLastMindmapMode` | `'true'` / `'false'` | `false` |
| （設定ではない）最後に開いたマインドマップ | — | `lastLoaded` | `created` のミリ秒を 10 進文字列で | なし |

- v2 は真偽値を `localStorage.x = true` で書いており、保存される文字列は `'true'` / `'false'`。v3 も同じ文字列を書く。
- `showLastMindmap` だけプロパティ名とキー名が違う（キーは v2 の `showLastMindmapMode`）。現在の `readSettings` はプロパティ名をそのままキーにしているので、プロパティ→キーの対応を明示的に持つ形に直す。
- `Strike Through Text` は v2 と同じく **Show = `filterStrikeThrough: false`、Hide = `true`**。

### 5.2 追加する関数

- `readSettings(storage)`: 既存。`showLastMindmap` を読むよう拡張（`'true'` のときだけ `true`）。
- `writeSetting(storage, key, value): boolean`: 1 項目を 5.1 の形式で書く。`setItem` が例外を投げたら握って `false` を返す（成功は `true`）。
- `readLastLoaded(storage): number | null`: `lastLoaded` を読み、有限で正の数ならその値、それ以外（未設定・壊れた値・例外）は `null`。
- `writeLastLoaded(storage, created: number): void`: `created > 0` のときだけ書く。例外は握る（通知もしない）。
- `pickStartupMindmap(items: readonly Mindmap[], lastLoaded: number | null, enabled: boolean): string | null`: `enabled` かつ `lastLoaded !== null` かつ `created === lastLoaded` の項目があればその `id`、無ければ `null`。同じ `created` が複数あれば一覧の先頭側を返す。純粋関数。

`storage` の型は既存にならい、必要なメソッドだけの `Pick<Storage, …>` とする。`window.localStorage` の参照自体が例外を投げうるので、参照は呼び出し側で関数の中に包む（既存の `readSettings` 呼び出しと同じ流儀）。

## 6. `Settings` メニュー（`src/app/AppView.tsx`）

### 6.1 位置と構成

ヘッダーの並びは `History` / `Edit` / **`Settings`** /（余白）/ `Session`。新しい UI 部品は作らず、既存の `Menu` / `MenuHeading` / `MenuItem`（`selected` を渡すとラジオ項目）/ `MenuSeparator` で組む。

```
Settings ▾
┌──────────────────────────────┐
│ FONT SIZE                    │
│ ○ 10                         │
│ ○ 12                         │
│ ● 14                         │
│ ○ 16                         │
│ ○ 18                         │
│ ○ 24                         │
│ ○ 36                         │
│ ──────────────────────────── │
│ WING MODE                    │
│ ● Both                       │
│ ○ Left Only                  │
│ ○ Right Only                 │
│ ──────────────────────────── │
│ LINE COLOR                   │
│ ○ On                         │
│ ● Off                        │
│ ──────────────────────────── │
│ STRIKE THROUGH TEXT          │
│ ● Show                       │
│ ○ Hide                       │
│ ──────────────────────────── │
│ OPEN LAST MINDMAP AT STARTUP │
│ ○ On                         │
│ ● Off                        │
└──────────────────────────────┘
```

（見出しの大文字化や選択印の見た目は既存の `Menu` のスタイルに従う。上の図は構成を示すもの。）

- 5 グループ、見出し 5 本、区切り線 4 本、項目 16 個。順序は上のとおり。
- 各グループは、現在の値の項目だけ `selected={true}`、他は `selected={false}`。
- すべての項目は常に有効（ログイン状態や本文の有無に依存しない）。
- 項目を選ぶと既存の `MenuItem` の挙動どおりメニューは閉じる。メニューは既存スタイルで最大高さを超えるとスクロールする（変更不要）。
- すでに選択中の項目を選んだ場合は何もしない（書き込みも通知もしない）。

### 6.2 props

- `AppViewProps` に `onSettingChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void` を追加する（シグネチャの細部は実装者に任せるが、1 項目ずつ変更を伝える形）。
- `settings` は既存の prop をそのまま使う。

### 6.3 変更時の流れ（`src/app/App.tsx`）

1. `writeSetting` で `localStorage` に書く。
2. 書き込みの成否にかかわらず、`App` の設定状態を更新する（図に即反映）。
3. 書き込みに失敗したときだけ、ステータスに `MSG.settingsSaveFailed` を出す（既存の `statusNotified`）。成功時は通知しない（図が変わること自体がフィードバック。「Open Last Mindmap at Startup」はメニューの選択印で分かる）。

### 6.4 追加する英語文言（`src/app/messages.ts`）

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

フォントサイズの項目は数値をそのまま表示する（文言キー不要）。

## 7. 起動時に前回のマインドマップを開く

### 7.1 「最後に開いたマインドマップ」の記録

次のときに `writeLastLoaded(created)` を呼ぶ。設定が Off でも記録は続ける（On にした次の起動からすぐ効くように。v2 と同じ）。

- ユーザーが `History` からマインドマップを開いたとき（v2 と同じ）。
- 起動時の自動オープンで開いたとき（同じ値の書き直しになる）。
- 新規マインドマップが最初に保存されて `created` が決まったとき（`saveCreated`）。**設計者の判断**: v2 は既存を開いたときだけ記録していたが、「さっき作ったマップ」が次回開かれないのは期待に反するため。

`created` が `0`（不明）のマインドマップは記録しない（前の値を残す）。開いているマインドマップを削除しても `lastLoaded` は消さない（次回起動時に一覧に無いので何も開かないだけ）。`History → New` でも消さない。

### 7.2 起動時の自動オープン

- 対象は、**アプリ起動後に最初に成功した一覧読み込み**の 1 回だけ。最初の読み込みが失敗し `Retry` で成功した場合は、その成功時を「最初」とする。
- 自動で開く権利は起動時に 1 つだけあり、次のうち**いちばん早いもの**で消える（**設計者の判断**）。消えたあとは、どの一覧読み込みでも自動では開かない。
  1. 一覧読み込みの結果（`listLoaded`）が受理されたとき。開いたかどうかに関係なく消費する。
  2. 起動時の認証解決のあとで認証状態が変わったとき（ログイン・ログアウト）。一度も読み込みが成功していなくても失効する。例: 未ログインの読み込みが失敗し、そのままログインした場合、ログイン後の読み込みでは開かない。
  3. ユーザーが先に操作したとき（本文を書き始めた、`History` から開いた、`New` を選んだ）。例: 一覧が届く前に書き始めて保存が先に完了し、あとから来た `listLoaded` が捨てられる場合も、ここで失効している。
- 条件: 権利が残っていて、その時点で `openId === null` かつ本文が空（ユーザーがまだ何も書いておらず、何も開いていない）。
- `pickStartupMindmap(items, readLastLoaded(), settings.showLastMindmap)` が `id` を返したら、そのマインドマップを開く。ステータス表示は `History` から開いたときと同じ。
- 開いたあとは、`History` から開いたときと同じく**エディタにフォーカスし、カーソルを先頭に置く**（**設計者の判断**: v2 も読み込み後にエディタへフォーカスしており、新しいタブを開いてすぐ書き始められることが価値のため）。現在この挙動は `mindmapOpened` ではなく `AppView` の `selectMindmap`（`selections` を増やして effect で `editor.jumpTo(0)`）が起こしているので、`App` から `mindmapOpened` を dispatch するだけでは起きない。自動オープンを `AppView` に伝える合図（props か state）を足して、同じ effect に乗せること。合図の形は実装者に任せる。
- 起動時の設定値で判定する（起動後にメニューで On にしても、その場では開かない）。
- 見つからない場合（未設定、削除済み、別アカウントのマップ）は何もせず、通知も出さない。

「最初の 1 回」をどこで覚えるか（`App` の ref か `appState` のフラグか）は実装者に任せる。判定そのものは 5.2 の純粋関数に置き、node でテストできること。

## 8. プレビュー（`src/dev/AppSamples.tsx`）

- 設定を state で持ち、`onSettingChange` で更新する。プレビュー上でも `Settings` メニューで図の見た目が変わること。
- プレビューでは `localStorage` に書かない（メモリ内のみ）。起動時の自動オープンはプレビューの対象外。

## 9. テストと確認

- **ユニットテスト（TDD）**
  - `src/settings/settings.test.ts`: `readSettings` の `showLastMindmap`（`showLastMindmapMode` キー、`'true'` のみ `true`）。`writeSetting` が 5 項目それぞれを 5.1 の文字列で書くこと、`setItem` が投げたら `false`。書いた値を `readSettings` で読み戻すと同じ設定になること。`readLastLoaded`（正常値、未設定、`'abc'`、`'0'`、負数、`getItem` が投げる）。`writeLastLoaded`（`0` は書かない、例外を握る）。`pickStartupMindmap`（一致、無効、`null`、一致なし、空の一覧）。
  - `src/app/messages.test.ts`: 6.4 の 14 キー。
  - `src/app/AppView.test.tsx`: `Settings` メニューが `Edit` と `Session` の間にあること。見出し 5・区切り 4・項目 16 の順序。既定の設定で `14` / `Both` / `Off` / `Show` / `Off` が選択状態（`aria-checked="true"`）であること。設定を変えた props で選択状態が移ること。
  - `src/app/AppView.test.tsx` には現在「`Settings` が描画されないこと」を検査するテストがあるので、新しい仕様に合わせて更新する。
  - 自動オープンの権利（7.2 の 3 つの消え方）は、置き場所にかかわらず node でテストできる形にする。`appState` に置く場合は `src/app/appState.test.ts` に、受理で消費・認証変化で失効・ユーザー操作で失効の各遷移のテスト。
- **ブラウザ確認**（DOM テスト環境が無いため）
  - プレビューページ: 5 グループの選択で図が即座に変わること（フォントサイズ、ウィング、線の色、取り消し線の表示/非表示）。
  - ビルドした `dist/`: 設定を変えて再読み込みしても保たれること。On にして再読み込みすると最後に開いたマップが開くこと。Off では開かないこと。
- **チェックポイント**: `npm test`, `npm run type-check`, `npm run lint`, `npm run build` がすべてエラー無し。
- `CLAUDE.md`: 仕様書・計画へのリンク追加、`settings/` の説明を「reads and writes」に更新、既存ユーザーデータの節に `localStorage` の設定キー（5.1）を追記。

## 10. 実装者に任せること

- `onSettingChange` と `writeSetting` の型の細部、プロパティ→キー対応の持ち方。
- `Settings` メニューを `AppView.tsx` 内の小さなコンポーネントに切り出すかどうか（`HistoryItems` / `SessionItems` にならうのが自然）。
- 自動で開く権利の持ち場所と、自動オープンを `AppView` に伝える合図の形（7.2）。
- `lastLoaded` を記録する呼び出しの置き場所（`App.tsx` のコールバックか、アクション経由か）。
