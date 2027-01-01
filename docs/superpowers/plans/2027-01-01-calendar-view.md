# Calendar View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the Sticker UI `Calendar View` modal dialog that extracts dated nodes (`YYYY/M/D`, `YYYY-MM-DD`, `M/D`) from the currently open mindmap, displays them on a Sunday-start monthly grid with branch-colored chips and strike-through styling, and jumps the editor cursor to the clicked event's line.

**Architecture:** Extract pure date parsing, event extraction, and month grid generation into `src/calendar/calendar.ts` (zero DOM/React dependencies, unit-tested in Node). Extend `src/app/appState.ts` with `calendarOpen` and double-modal guards, add 5 English `MSG` keys, and add `size?: 'default' | 'wide'` to `src/ui/Dialog.tsx`. Build `src/app/CalendarDialog.tsx` as a props-driven component reusing `<Dialog size="wide">`, wire it from `Layout > Calendar View` and an independent status bar button, and hook click-to-jump (auto-switching `mindmapOnly` back to `focusMindmap`) in `src/app/AppView.tsx`.

**Tech Stack:** React 18, TypeScript 5, Vite 5, Vitest 2 (node environment, `react-dom/server`), CSS Modules using `src/ui/tokens.ts` (`var(--mm-…)`). No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2027-01-01-calendar-view-design.md`

## Global Constraints

- Do NOT add any calendar/date runtime libraries (FullCalendar, date-fns, dayjs, etc.).
- Do NOT add new color tokens; use only existing `var(--mm-…)` tokens from `src/ui/tokens.ts`.
- Do NOT emit `style=` attributes in SSR HTML (maintain MV3 CSP `style-src 'self'; font-src 'self'`).
- Keep calendar calculation logic pure and DOM-free under `src/calendar/calendar.ts`.
- UI copy is English-only in `src/app/messages.ts`; `AppView` and `CalendarDialog` receive state and callbacks through props; modal open/close transitions live in `src/app/appState.ts`.
- Comments and one-line git commit messages must be in English.
- Never modify `manifest.json`, and never commit sensitive files (`mindmap-tab-firebase-adminsdk-*.json`, `.channels_cache_v2.json`, `.users_cache.json`) or `.superpowers/`.
- `npm run lint` passing bar is 0 errors and <= 23 known `no-console` warnings.

---

### Task 1: 日付抽出・カレンダー計算モジュール

**Files:**
- Create: `src/calendar/calendar.ts`
- Create: `src/calendar/calendar.test.ts`

**Interfaces:**
- Consumes: `Node` (`src/mindmap/node.ts` — `text`, `position`, `parent`, `children`, `tokens`, `Node.visit`)
- Produces:
  - `export interface CalendarDate { year: number; month: number; day: number }`
  - `export interface CalendarMonth { year: number; month: number }`
  - `export type EventAccent = 'root' | 'branch0' | 'branch1' | 'branch2' | 'branch3'`
  - `export interface CalendarEvent { id: string; date: CalendarDate; dateKey: string; title: string; position: number; accent: EventAccent; allStrike: boolean }`
  - `export interface CalendarCell { date: CalendarDate; dateKey: string; inMonth: boolean; isToday: boolean; events: CalendarEvent[] }`
  - `export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const`
  - `export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const`
  - `export function todayDate(now?: Date): CalendarDate`
  - `export function formatDateKey(date: CalendarDate): string`
  - `export function parseDateFromText(text: string, currentYear: number): CalendarDate | null`
  - `export function extractCalendarEvents(root: Node | null, currentYear: number): CalendarEvent[]`
  - `export function shiftMonth(month: CalendarMonth, delta: number): CalendarMonth`
  - `export function formatMonthTitle(month: CalendarMonth): string`
  - `export function buildMonthGrid(month: CalendarMonth, events: readonly CalendarEvent[], today: CalendarDate): CalendarCell[]`

- [x] **Step 1: 失敗するテストを書く（`src/calendar/calendar.test.ts`）**

```ts
import { describe, expect, it } from 'vitest';
import { parse } from '../mindmap/parser';
import {
  buildMonthGrid,
  extractCalendarEvents,
  formatDateKey,
  formatMonthTitle,
  MONTH_NAMES,
  parseDateFromText,
  shiftMonth,
  todayDate,
  WEEKDAYS,
} from './calendar';

const defaultSettings = { filterStrikeThrough: false };

describe('constants and date helpers', () => {
  it('exposes Sunday-start weekdays and 12 English month names', () => {
    expect(WEEKDAYS).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(MONTH_NAMES).toHaveLength(12);
    expect(MONTH_NAMES[0]).toBe('January');
    expect(MONTH_NAMES[11]).toBe('December');
  });

  it('converts a Date to local CalendarDate', () => {
    expect(todayDate(new Date(2027, 0, 5, 23, 59))).toEqual({ year: 2027, month: 1, day: 5 });
  });

  it('formats zero-padded YYYY-MM-DD keys', () => {
    expect(formatDateKey({ year: 2027, month: 1, day: 5 })).toBe('2027-01-05');
    expect(formatDateKey({ year: 2026, month: 12, day: 31 })).toBe('2026-12-31');
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftMonth({ year: 2027, month: 3 }, 14)).toEqual({ year: 2028, month: 5 });
    expect(shiftMonth({ year: 2027, month: 3 }, -15)).toEqual({ year: 2025, month: 12 });
  });

  it('formats month title without locale dependency', () => {
    expect(formatMonthTitle({ year: 2027, month: 1 })).toBe('January 2027');
    expect(formatMonthTitle({ year: 2026, month: 12 })).toBe('December 2026');
  });
});

describe('parseDateFromText', () => {
  it.each([
    ['2027/1/5 Kickoff', { year: 2027, month: 1, day: 5 }],
    ['2027/01/05 Kickoff', { year: 2027, month: 1, day: 5 }],
    ['2027-01-05 Release', { year: 2027, month: 1, day: 5 }],
    ['2027-4-9 Review', { year: 2027, month: 4, day: 9 }],
    ['4/24 Trip', { year: 2027, month: 4, day: 24 }],
    ['Due on 12/31!', { year: 2027, month: 12, day: 31 }],
    ['Leap 2024/2/29 ok', { year: 2024, month: 2, day: 29 }],
  ])('parses "%s"', (input, expected) => {
    expect(parseDateFromText(input, 2027)).toEqual(expected);
  });

  it.each([
    'No date here',
    'Non-leap 2027/2/29',
    'Invalid 2027/2/30',
    'Invalid 13/40',
    'Invalid 2027-13-01',
    'Short year 999/1/1',
    'Digit bounded 12/34/56',
    'Score 100/200',
    'Ratio 1-2',
  ])('returns null for "%s"', input => {
    expect(parseDateFromText(input, 2027)).toBeNull();
  });

  it('skips an invalid date candidate and returns a later valid date', () => {
    expect(parseDateFromText('2027/2/30 -> 2027/3/2', 2027)).toEqual({
      year: 2027,
      month: 3,
      day: 2,
    });
  });
});

describe('extractCalendarEvents', () => {
  it('returns an empty list for a null root', () => {
    expect(extractCalendarEvents(null, 2027)).toEqual([]);
  });

  it('extracts dated nodes with ancestor titles, accents, strike state, and editor order', () => {
    const text = [
      '2026/12/15 Root milestone',
      '\tTrip',
      '\t\t12/20 **Flight**',
      '\t\t[Guide](https://example.com/2026/12/25)',
      '\tWork',
      '\t\t~~2026-12-21 Old task~~',
      '\t\t2026-12-22 ~~Partial~~ task',
      '\tHome',
      '\t\t12/23 Clean',
      '\tFun',
      '\t\t12/24 Party',
      '\tExtra',
      '\t\t12/25 Wrap up',
    ].join('\n');

    const root = parse(text, defaultSettings);
    const events = extractCalendarEvents(root, 2026);

    expect(events.map(e => ({ dateKey: e.dateKey, title: e.title, accent: e.accent, allStrike: e.allStrike }))).toEqual([
      { dateKey: '2026-12-15', title: '2026/12/15 Root milestone', accent: 'root', allStrike: false },
      { dateKey: '2026-12-20', title: 'Trip 12/20 Flight', accent: 'branch0', allStrike: false },
      { dateKey: '2026-12-21', title: 'Work 2026-12-21 Old task', accent: 'branch1', allStrike: true },
      { dateKey: '2026-12-22', title: 'Work 2026-12-22 Partial task', accent: 'branch1', allStrike: false },
      { dateKey: '2026-12-23', title: 'Home 12/23 Clean', accent: 'branch2', allStrike: false },
      { dateKey: '2026-12-24', title: 'Fun 12/24 Party', accent: 'branch3', allStrike: false },
      { dateKey: '2026-12-25', title: 'Extra 12/25 Wrap up', accent: 'branch0', allStrike: false },
    ]);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].position).toBeGreaterThan(events[i - 1].position);
    }
    expect(events[1].id).toBe(`${events[1].position}:2026-12-20`);
  });

  it('respects filterStrikeThrough via the parsed root', () => {
    const text = ['Plan', '\t~~12/21 Cancelled~~', '\t12/22 Active'].join('\n');
    const root = parse(text, { filterStrikeThrough: true });
    const events = extractCalendarEvents(root, 2026);
    expect(events.map(e => e.dateKey)).toEqual(['2026-12-22']);
  });
});

describe('buildMonthGrid', () => {
  it('builds 4 weeks for February 2026 (starts Sunday, ends Saturday)', () => {
    const cells = buildMonthGrid(
      { year: 2026, month: 2 },
      [],
      { year: 2026, month: 2, day: 14 }
    );
    expect(cells).toHaveLength(28);
    expect(cells[0].dateKey).toBe('2026-02-01');
    expect(cells[27].dateKey).toBe('2026-02-28');
    expect(cells.every(c => c.inMonth)).toBe(true);
    expect(cells.filter(c => c.isToday).map(c => c.dateKey)).toEqual(['2026-02-14']);
  });

  it('builds 5 weeks for December 2026 and preserves event order within each day', () => {
    const text = ['Trip', '\t12/20 First', '\t12/20 Second', '\t1/2 Next year'].join('\n');
    const root = parse(text, defaultSettings);
    const events = extractCalendarEvents(root, 2026);
    const cells = buildMonthGrid(
      { year: 2026, month: 12 },
      events,
      { year: 2026, month: 12, day: 20 }
    );
    expect(cells).toHaveLength(35);
    expect(cells[0].dateKey).toBe('2026-11-29');
    expect(cells[0].inMonth).toBe(false);
    expect(cells[34].dateKey).toBe('2027-01-02');
    expect(cells[34].inMonth).toBe(false);
    expect(cells[34].events.map(e => e.title)).toEqual(['Trip 1/2 Next year']);
    const dec20 = cells.find(c => c.dateKey === '2026-12-20');
    expect(dec20?.isToday).toBe(true);
    expect(dec20?.events.map(e => e.title)).toEqual(['Trip 12/20 First', 'Trip 12/20 Second']);
  });

  it('builds 6 weeks for August 2026 (starts Saturday, 31 days)', () => {
    const cells = buildMonthGrid(
      { year: 2026, month: 8 },
      [],
      { year: 2026, month: 8, day: 1 }
    );
    expect(cells).toHaveLength(42);
    expect(cells[0].dateKey).toBe('2026-07-26');
    expect(cells[6].dateKey).toBe('2026-08-01');
    expect(cells[36].dateKey).toBe('2026-08-31');
    expect(cells[41].dateKey).toBe('2026-09-05');
  });
});
```

- [x] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/calendar/calendar.test.ts`
Expected: FAIL

- [x] **Step 3: 実装する（`src/calendar/calendar.ts`）**

```ts
// Pure date parsing, event extraction, and monthly grid helpers for Calendar View.
import Node from '../mindmap/node';

export interface CalendarDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface CalendarMonth {
  year: number;
  month: number; // 1..12
}

export type EventAccent = 'root' | 'branch0' | 'branch1' | 'branch2' | 'branch3';

export interface CalendarEvent {
  id: string;
  date: CalendarDate;
  dateKey: string;
  title: string;
  position: number;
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

const DATE_PATTERN =
  /(?<!\d)(?:(\d{4})\/(\d{1,2})\/(\d{1,2})|(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2}))(?!\d)/g;

const BRANCH_ACCENTS: readonly EventAccent[] = ['branch0', 'branch1', 'branch2', 'branch3'];

const pad2 = (n: number) => String(n).padStart(2, '0');

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isValidDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 9999) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

/** Returns today's local calendar date. */
export function todayDate(now: Date = new Date()): CalendarDate {
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

/** Formats a calendar date as a zero-padded YYYY-MM-DD key. */
export function formatDateKey(date: CalendarDate): string {
  return `${date.year}-${pad2(date.month)}-${pad2(date.day)}`;
}

/** Parses the first valid date (YYYY/M/D, YYYY-MM-DD, or M/D) in plain node text. */
export function parseDateFromText(text: string, currentYear: number): CalendarDate | null {
  DATE_PATTERN.lastIndex = 0;
  let match = DATE_PATTERN.exec(text);
  while (match) {
    let year: number;
    let month: number;
    let day: number;
    if (match[1] !== undefined) {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
    } else if (match[4] !== undefined) {
      year = Number(match[4]);
      month = Number(match[5]);
      day = Number(match[6]);
    } else {
      year = currentYear;
      month = Number(match[7]);
      day = Number(match[8]);
    }
    if (isValidDate(year, month, day)) {
      return { year, month, day };
    }
    match = DATE_PATTERN.exec(text);
  }
  return null;
}

function isNodeAllStrike(node: Node): boolean {
  const nonEmpty = node.tokens.filter(token => token.text.trim().length > 0);
  return nonEmpty.length > 0 && nonEmpty.every(token => token.isStrikeThrough());
}

function buildEventTitle(node: Node): string {
  if (node.parent === null) return node.text;
  const parts: string[] = [];
  let current: Node | null = node;
  while (current !== null && current.parent !== null) {
    parts.push(current.text);
    current = current.parent;
  }
  return parts.reverse().join(' ');
}

function resolveAccent(root: Node, node: Node): EventAccent {
  if (node.parent === null) return 'root';
  let top = node;
  while (top.parent !== null && top.parent !== root) {
    top = top.parent;
  }
  const index = root.children.indexOf(top);
  return index >= 0 ? BRANCH_ACCENTS[index % BRANCH_ACCENTS.length] : 'branch0';
}

/** Extracts calendar events from a parsed mindmap tree in editor order. */
export function extractCalendarEvents(root: Node | null, currentYear: number): CalendarEvent[] {
  if (!root) return [];
  const events: CalendarEvent[] = [];
  Node.visit(root, node => {
    const date = parseDateFromText(node.text, currentYear);
    if (!date) return;
    const dateKey = formatDateKey(date);
    events.push({
      id: `${node.position}:${dateKey}`,
      date,
      dateKey,
      title: buildEventTitle(node),
      position: node.position,
      accent: resolveAccent(root, node),
      allStrike: isNodeAllStrike(node),
    });
  });
  return events;
}

/** Moves a calendar month forward or backward by delta months. */
export function shiftMonth(month: CalendarMonth, delta: number): CalendarMonth {
  const index = month.year * 12 + (month.month - 1) + delta;
  const year = Math.floor(index / 12);
  const nextMonth = ((index % 12) + 12) % 12 + 1;
  return { year, month: nextMonth };
}

/** Formats a month heading in English without locale dependency. */
export function formatMonthTitle(month: CalendarMonth): string {
  return `${MONTH_NAMES[month.month - 1]} ${month.year}`;
}

/** Builds a Sunday-start monthly calendar grid (4 to 6 weeks, 28 to 42 cells). */
export function buildMonthGrid(
  month: CalendarMonth,
  events: readonly CalendarEvent[],
  today: CalendarDate
): CalendarCell[] {
  const byDate = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const list = byDate.get(event.dateKey);
    if (list) list.push(event);
    else byDate.set(event.dateKey, [event]);
  }

  const firstDayOfWeek = new Date(Date.UTC(month.year, month.month - 1, 1)).getUTCDay();
  const totalDays = daysInMonth(month.year, month.month);
  const cellCount = Math.ceil((firstDayOfWeek + totalDays) / 7) * 7;
  const todayKey = formatDateKey(today);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < cellCount; i++) {
    const utc = new Date(Date.UTC(month.year, month.month - 1, 1 - firstDayOfWeek + i));
    const date: CalendarDate = {
      year: utc.getUTCFullYear(),
      month: utc.getUTCMonth() + 1,
      day: utc.getUTCDate(),
    };
    const dateKey = formatDateKey(date);
    cells.push({
      date,
      dateKey,
      inMonth: date.year === month.year && date.month === month.month,
      isToday: dateKey === todayKey,
      events: byDate.get(dateKey) ?? [],
    });
  }
  return cells;
}
```

- [x] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新規警告 0）

- [x] **Step 5: コミットする**

```bash
git add src/calendar/calendar.ts src/calendar/calendar.test.ts
git commit -m "Add calendar date extraction and month grid module"
```

---

### Task 2: 状態遷移・英語文言・ワイド `Dialog` 拡張

**Files:**
- Modify: `src/app/appState.ts`
- Modify: `src/app/appState.test.ts`
- Modify: `src/app/messages.ts`
- Modify: `src/app/messages.test.ts`
- Modify: `src/ui/Dialog.tsx`
- Modify: `src/ui/Dialog.module.css`
- Modify: `src/ui/components.test.tsx`

**Interfaces:**
- Produces:
  - `AppState.calendarOpen: boolean`（`src/app/appState.ts`、`initialState` で `false`）
  - `AppAction`: `{ type: 'calendarOpened' } | { type: 'calendarClosed' }`
  - `MSG` 新規 5 キー（`src/app/messages.ts`）: `calendarView`, `calendarPrev`, `calendarNext`, `calendarToday`, `calendarEmptyHint`
  - `DialogProps.size?: 'default' | 'wide'`（`src/ui/Dialog.tsx`）

- [ ] **Step 1: 失敗するテストを書く（`src/app/appState.test.ts`, `src/app/messages.test.ts`, `src/ui/components.test.tsx`）**

`src/app/appState.test.ts` に追加（既存の `reduce` / `initialState` / `signedOut` / `signedIn` ヘルパーにならう）:
- `initialState.calendarOpen` が `false`。
- `calendarOpened` で `calendarOpen: true` になり、すでに `true` なら同じ参照を返す。
- `calendarOpened` は `login.open === true` または `deleteDialog.open === true` のとき同じ参照を返す。
- `calendarClosed` で `calendarOpen: false` になり、すでに `false` なら同じ参照を返す。
- `loginOpened` / `deleteOpened` / `authResolved`（`pending -> signedOut`, `signedOut -> signedIn`, `signedIn -> signedOut`）が `calendarOpen: false` に閉じる。

`src/app/messages.test.ts` の `expect(fixed).toEqual({ ... })` に追加:
```ts
      calendarView: 'Calendar View',
      calendarPrev: 'Previous month',
      calendarNext: 'Next month',
      calendarToday: 'Today',
      calendarEmptyHint: 'Add dates like 2026/04/24 or 4/24 to nodes to see them here.',
```

`src/ui/components.test.tsx` の `describe('Dialog', ...)` に追加:
```ts
  it('supports the wide size variant without inline styles', () => {
    const narrow = html(
      <Dialog open={false} dismissible onClose={noop} label="Narrow">
        x
      </Dialog>
    );
    const wide = html(
      <Dialog open={false} dismissible onClose={noop} label="Wide" size="wide">
        x
      </Dialog>
    );
    expect(narrow).not.toContain('panelWide');
    expect(wide).toContain('panelWide');
    expect(wide).not.toContain('style=');
  });
```

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/appState.test.ts src/app/messages.test.ts src/ui/components.test.tsx`
Expected: FAIL

- [ ] **Step 3: 実装する**

1. `src/app/appState.ts`:
   - `AppState` に `calendarOpen: boolean;`、`initialState` に `calendarOpen: false,` を追加。
   - `AppAction` に `| { type: 'calendarOpened' }` と `| { type: 'calendarClosed' }` を追加。
   - `resolveAuth`: `pending -> signedOut` 分岐と `signedIn` 復帰の両方に `calendarOpen: false,` を追加（`signOut` は `initialState` ベースなので自動的に `false`）。
   - `deleteOpened`: `{ ...state, calendarOpen: false, deleteDialog: { open: true, busy: false, error: null } }`。
   - `loginOpened`: `{ ...state, calendarOpen: false, login: { ...closedLogin, open: true } }`。
   - `calendarOpened` / `calendarClosed`:
     ```ts
       case 'calendarOpened':
         if (state.calendarOpen || state.login.open || state.deleteDialog.open) return state;
         return { ...state, calendarOpen: true };
       case 'calendarClosed':
         if (!state.calendarOpen) return state;
         return { ...state, calendarOpen: false };
     ```
2. `src/app/messages.ts`:
   - 5 キーを追加:
     ```ts
       calendarView: 'Calendar View',
       calendarPrev: 'Previous month',
       calendarNext: 'Next month',
       calendarToday: 'Today',
       calendarEmptyHint: 'Add dates like 2026/04/24 or 4/24 to nodes to see them here.',
     ```
3. `src/ui/Dialog.tsx` / `src/ui/Dialog.module.css`:
   - `DialogProps` に `size?: 'default' | 'wide';`（既定 `'default'`）を追加。
   - `<Card className={size === 'wide' ? `${styles.panel} ${styles.panelWide}` : styles.panel}>`。
   - `Dialog.module.css` に追加:
     ```css
     .panelWide {
       display: flex;
       flex-direction: column;
       width: min(92vw, 860px);
       max-height: min(88vh, 720px);
     }
     ```

- [ ] **Step 4: チェックポイントを実行する**

Run: `npm test && npm run type-check && npm run lint`
Expected: PASS（0 errors、新規警告 0）

- [ ] **Step 5: コミットする**

```bash
git add src/app/appState.ts src/app/appState.test.ts src/app/messages.ts src/app/messages.test.ts src/ui/Dialog.tsx src/ui/Dialog.module.css src/ui/components.test.tsx
git commit -m "Add Calendar View state transitions, messages, and wide Dialog variant"
```

---

### Task 3: `CalendarDialog`・`AppView`/`App` 配線・プレビュー・`CLAUDE.md`・検証

**Files:**
- Create: `src/app/CalendarDialog.tsx`
- Create: `src/app/CalendarDialog.module.css`
- Modify: `src/app/AppView.tsx`
- Modify: `src/app/AppView.module.css`
- Modify: `src/app/AppView.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/dev/AppSamples.tsx`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes:
  - Task 1: `CalendarDate`, `CalendarEvent`, `EventAccent`, `WEEKDAYS`, `buildMonthGrid`, `extractCalendarEvents`, `formatMonthTitle`, `shiftMonth`, `todayDate`（`src/calendar/calendar.ts`）
  - Task 2: `AppState.calendarOpen`, `MSG`（新規 5 キー）, `Dialog`（`size="wide"`）
  - Existing: `Face`, `MenuItem`, `MenuSeparator`, `presetLayout`, `parsedRoot`
- Produces:
  - `CalendarDialogProps`（`src/app/CalendarDialog.tsx`）: `{ open: boolean; root: Node | null; today: CalendarDate; onClose: () => void; onSelectEvent: (position: number) => void }`
  - `AppViewProps` に追加: `onCalendarOpen: () => void`, `onCalendarClose: () => void`, `calendarToday?: CalendarDate`

- [ ] **Step 1: 失敗するテストを書く（`src/app/AppView.test.tsx`）**

`view` ヘルパーに `onCalendarOpen={noop}`, `onCalendarClose={noop}` を渡し、次を追加テスト:
- `Layout` メニュー内に `Calendar View` の `role="menuitem"` が存在すること。
- ステータスバーに `aria-label="Calendar View"` の独立ボタン（`role="group" aria-label="Layout"` の外）が存在すること。
- `calendarOpen: true`（`calendarToday={{ year: 2026, month: 12, day: 20 }}`）のとき:
  - `dialog[aria-label="Calendar View"]` が `panelWide` クラス付きで描画されること。
  - 月見出し `December 2026`、曜日 `Sun`〜`Sat`、`<` / `Today`（`data-autofocus` 付き）/ `>` / `×` ボタンが描画されること。
  - 複数枝色（`accentRoot` / `accentBranch0` / `accentBranch1` / `accentBranch2` / `accentBranch3`）と取り消し線（`eventStrike`）のイベントチップが `title` 属性付きで描画されること。
  - イベント 0 件のときは `MSG.calendarEmptyHint` が描画され、イベントがあるときは描画されないこと。
  - いずれの状態でも SSR HTML に `style=` 属性が無いこと。

- [ ] **Step 2: テストが失敗することを確認する**

Run: `npx vitest run src/app/AppView.test.tsx`
Expected: FAIL

- [ ] **Step 3: 実装する**

1. `src/app/CalendarDialog.module.css`（既存 `var(--mm-…)` トークンのみ使用）:
   ```css
   .header {
     display: flex;
     flex: none;
     align-items: center;
     justify-content: space-between;
     gap: 12px;
     margin-bottom: 12px;
   }

   .titleRow {
     display: flex;
     align-items: center;
     gap: 10px;
     min-width: 0;
   }

   .title {
     margin: 0;
     font-size: 18px;
     font-weight: 700;
     white-space: nowrap;
   }

   .nav {
     display: flex;
     flex: none;
     align-items: center;
     gap: 6px;
   }

   .navButton {
     display: inline-flex;
     align-items: center;
     justify-content: center;
     min-width: 30px;
     height: 30px;
     padding: 0 10px;
     border: var(--mm-line-control) solid var(--mm-ink);
     border-radius: var(--mm-radius-pill);
     background: var(--mm-surface);
     color: var(--mm-ink);
     font: inherit;
     font-size: 12px;
     font-weight: 700;
     cursor: pointer;
   }

   .navButton:hover {
     background: var(--mm-hover);
   }

   .navButton:focus-visible {
     outline: none;
     box-shadow: 0 0 0 var(--mm-ring-focus) var(--mm-focus);
   }

   .close {
     display: inline-flex;
     align-items: center;
     justify-content: center;
     width: 30px;
     height: 30px;
     padding: 0;
     border: var(--mm-line-control) solid var(--mm-ink);
     border-radius: 50%;
     background: var(--mm-surface);
     color: var(--mm-ink);
     font-size: 18px;
     line-height: 1;
     cursor: pointer;
   }

   .close:hover {
     background: var(--mm-hover);
   }

   .close:focus-visible {
     outline: none;
     box-shadow: 0 0 0 var(--mm-ring-focus) var(--mm-focus);
   }

   .gridWrap {
     flex: 1;
     min-height: 0;
     overflow-y: auto;
     border: var(--mm-line-card) solid var(--mm-ink);
     border-radius: var(--mm-radius-field);
     background: var(--mm-surface);
   }

   .weekdays {
     display: grid;
     grid-template-columns: repeat(7, minmax(0, 1fr));
     border-bottom: var(--mm-line-control) solid var(--mm-ink);
     background: var(--mm-hover);
   }

   .weekday {
     padding: 6px 4px;
     font-size: 11px;
     font-weight: 700;
     text-align: center;
     border-right: 1px solid var(--mm-guide);
   }

   .weekday:last-child {
     border-right: 0;
   }

   .grid {
     display: grid;
     grid-template-columns: repeat(7, minmax(0, 1fr));
   }

   .cell {
     display: flex;
     flex-direction: column;
     gap: 3px;
     min-width: 0;
     min-height: 82px;
     padding: 5px;
     border-right: 1px solid var(--mm-guide);
     border-bottom: 1px solid var(--mm-guide);
     background: var(--mm-surface);
   }

   .cell:nth-child(7n) {
     border-right: 0;
   }

   .cellOutside {
     background: var(--mm-bg);
     color: var(--mm-muted-text);
   }

   .dayRow {
     display: flex;
     align-items: center;
     justify-content: flex-end;
   }

   .dayNumber {
     display: inline-flex;
     align-items: center;
     justify-content: center;
     min-width: 22px;
     height: 22px;
     padding: 0 4px;
     border-radius: 50%;
     font-size: 11px;
     font-weight: 700;
   }

   .dayToday {
     border: var(--mm-line-control) solid var(--mm-ink);
     background: var(--mm-yellow);
     color: var(--mm-ink);
   }

   .events {
     display: flex;
     flex-direction: column;
     gap: 3px;
     min-width: 0;
   }

   .event {
     display: block;
     width: 100%;
     padding: 2px 6px;
     overflow: hidden;
     border: 1.5px solid var(--mm-ink);
     border-radius: var(--mm-radius-item);
     color: var(--mm-ink);
     font: inherit;
     font-size: 11px;
     font-weight: 700;
     line-height: 1.3;
     text-align: left;
     text-overflow: ellipsis;
     white-space: nowrap;
     cursor: pointer;
   }

   .event:hover {
     filter: brightness(0.96);
   }

   .event:focus-visible {
     outline: none;
     box-shadow: 0 0 0 var(--mm-ring-focus) var(--mm-focus);
   }

   .accentRoot {
     background: var(--mm-yellow);
   }

   .accentBranch0 {
     background: var(--mm-green);
   }

   .accentBranch1 {
     background: var(--mm-red);
   }

   .accentBranch2 {
     background: var(--mm-blue);
   }

   .accentBranch3 {
     background: var(--mm-purple);
   }

   .eventStrike {
     border-color: var(--mm-muted-line);
     background: var(--mm-surface);
     color: var(--mm-muted-text);
     text-decoration: line-through;
   }

   .emptyHint {
     flex: none;
     margin: 10px 0 0;
     color: var(--mm-muted-text);
     font-size: 12px;
     text-align: center;
   }
   ```
2. `src/app/CalendarDialog.tsx`:
   ```tsx
   import { useMemo, useState } from 'react';
   import {
     WEEKDAYS,
     buildMonthGrid,
     extractCalendarEvents,
     formatMonthTitle,
     shiftMonth,
     type CalendarDate,
     type CalendarMonth,
     type EventAccent,
   } from '../calendar/calendar';
   import type Node from '../mindmap/node';
   import { Dialog } from '../ui/Dialog';
   import { Face } from '../ui/Face';
   import { MSG } from './messages';
   import styles from './CalendarDialog.module.css';

   export interface CalendarDialogProps {
     open: boolean;
     root: Node | null;
     today: CalendarDate;
     onClose: () => void;
     onSelectEvent: (position: number) => void;
   }

   const ACCENT_CLASS: Record<EventAccent, string> = {
     root: styles.accentRoot,
     branch0: styles.accentBranch0,
     branch1: styles.accentBranch1,
     branch2: styles.accentBranch2,
     branch3: styles.accentBranch3,
   };

   function CalendarBody({
     root,
     today,
     onClose,
     onSelectEvent,
   }: Omit<CalendarDialogProps, 'open'>) {
     const [month, setMonth] = useState<CalendarMonth>({ year: today.year, month: today.month });
     const events = useMemo(() => extractCalendarEvents(root, today.year), [root, today.year]);
     const cells = useMemo(() => buildMonthGrid(month, events, today), [month, events, today]);

     return (
       <>
         <div className={styles.header}>
           <div className={styles.titleRow}>
             <Face kind="happy" size={28} />
             <h2 className={styles.title}>{formatMonthTitle(month)}</h2>
           </div>
           <div className={styles.nav}>
             <button
               type="button"
               className={styles.navButton}
               aria-label={MSG.calendarPrev}
               onClick={() => setMonth(current => shiftMonth(current, -1))}
             >
               &lt;
             </button>
             <button
               type="button"
               className={styles.navButton}
               data-autofocus=""
               onClick={() => setMonth({ year: today.year, month: today.month })}
             >
               {MSG.calendarToday}
             </button>
             <button
               type="button"
               className={styles.navButton}
               aria-label={MSG.calendarNext}
               onClick={() => setMonth(current => shiftMonth(current, 1))}
             >
               &gt;
             </button>
             <button
               type="button"
               className={styles.close}
               aria-label={MSG.close}
               onClick={onClose}
             >
               &times;
             </button>
           </div>
         </div>
         <div className={styles.gridWrap}>
           <div className={styles.weekdays} aria-hidden="true">
             {WEEKDAYS.map(day => (
               <div key={day} className={styles.weekday}>
                 {day}
               </div>
             ))}
           </div>
           <div className={styles.grid}>
             {cells.map(cell => (
               <div
                 key={cell.dateKey}
                 className={cell.inMonth ? styles.cell : `${styles.cell} ${styles.cellOutside}`}
                 data-date={cell.dateKey}
               >
                 <div className={styles.dayRow}>
                   <span
                     className={
                       cell.isToday ? `${styles.dayNumber} ${styles.dayToday}` : styles.dayNumber
                     }
                   >
                     {cell.date.day}
                   </span>
                 </div>
                 {cell.events.length > 0 && (
                   <div className={styles.events}>
                     {cell.events.map(event => (
                       <button
                         key={event.id}
                         type="button"
                         className={[
                           styles.event,
                           event.allStrike ? styles.eventStrike : ACCENT_CLASS[event.accent],
                         ].join(' ')}
                         title={event.title}
                         onClick={() => onSelectEvent(event.position)}
                       >
                         {event.title}
                       </button>
                     ))}
                   </div>
                 )}
               </div>
             ))}
           </div>
         </div>
         {events.length === 0 && <p className={styles.emptyHint}>{MSG.calendarEmptyHint}</p>}
       </>
     );
   }

   export function CalendarDialog({ open, root, today, onClose, onSelectEvent }: CalendarDialogProps) {
     return (
       <Dialog open={open} dismissible onClose={onClose} label={MSG.calendarView} size="wide">
         {open && (
           <CalendarBody
             root={root}
             today={today}
             onClose={onClose}
             onSelectEvent={onSelectEvent}
           />
         )}
       </Dialog>
     );
   }
   ```
3. `src/app/AppView.module.css`:
   - `.layoutButtons` から `margin-left: auto;` を `.statusRight` に移す:
     ```css
     .statusRight {
       display: flex;
       flex: none;
       align-items: center;
       gap: 8px;
       margin-left: auto;
     }

     .layoutButtons {
       display: flex;
       flex: none;
       align-items: center;
       gap: 4px;
     }
     ```
4. `src/app/AppView.tsx`:
   - `AppViewProps` に `onCalendarOpen: () => void`, `onCalendarClose: () => void`, `calendarToday?: CalendarDate` を追加。
   - `CalendarIcon` SVG（16×12、`aria-hidden="true"`、`currentColor` で既存レイアウトボタンと統一）を追加。
   - `Layout` メニューに `<MenuSeparator />` と `<MenuItem onSelect={onCalendarOpen}>{MSG.calendarView}</MenuItem>` を追加。
   - ステータスバー右側を `<div className={styles.statusRight}>` で包み、`<LayoutButtons>` の左隣に独立のカレンダーボタン（`<button type="button" className={styles.layoutButton} aria-label={MSG.calendarView} title={MSG.calendarView} onClick={onCalendarOpen}><CalendarIcon /></button>`）を配置。
   - `jumpRequest` state と `useEffect` でイベントクリック時に `onCalendarClose()` → `mindmapOnly` なら `onLayoutChange(presetLayout('focusMindmap'))` → `editor.current?.jumpTo(position)` を実行。
   - `<CalendarDialog open={calendarOpen} root={parsedRoot} today={calendarToday ?? todayDate()} onClose={onCalendarClose} onSelectEvent={handleSelectCalendarEvent} />` をレンダリング。
5. `src/app/App.tsx`:
   - `onCalendarOpen={() => dispatch({ type: 'calendarOpened' })}`
   - `onCalendarClose={() => dispatch({ type: 'calendarClosed' })}`
6. `src/dev/AppSamples.tsx`:
   - `SAMPLES` に 2 サンプル追加:
     - `Calendar dialog`: `calendarToday={{ year: 2026, month: 12, day: 20 }}`、`content` にルート日付・複数枝色・`~~取り消し線~~`・`YYYY-MM-DD`・`M/D`・URL 内日付（非誤爆確認用）を含む。
     - `Calendar dialog (empty)`: `calendarToday={{ year: 2026, month: 12, day: 20 }}`、空コンテンツでヒント表示を確認。
   - `onCalendarOpen` / `onCalendarClose` を配線。
7. `CLAUDE.md`:
   - `Layout of src/` に `- \`calendar/\` — date extraction and monthly calendar grid calculations` を 1 行追加。
   - Design spec / Plan 行に `docs/superpowers/specs/2027-01-01-calendar-view-design.md` と `docs/superpowers/plans/2027-01-01-calendar-view.md` を追記（それ以外は変更しない）。

- [ ] **Step 4: 最終チェックポイントを実行する**

Run:
```bash
npm test && npm run type-check && npm run lint && npm run build
```
Expected: 全テスト PASS、type-check / lint / build すべてエラー 0、新規警告 0（既知の `no-console` 23 件以下）。

- [ ] **Step 5: ブラウザと実機 `chrome-extension://` で確認する**

- `dist/`（unpacked `chrome-extension://`）と Vite プレビューページ（Playwright Chromium、`node_modules/.bin/vite` 直接起動で検証後に確実に停止）:
  - `Layout > Calendar View` とステータスバーボタン双方からの開閉、`<` / `Today` / `>` 月移動、Esc / `×` クローズ。
  - イベントクリック → ダイアログ閉鎖＋エディタ該当行へ `selectionStart` 移動、`MindMap only` からのクリック時に `Focus on MindMap`（分割表示）へ自動復帰すること。
  - `Settings > Strike Through Text: Hide / Show` との連動。
  - プレビューサンプル `Calendar dialog` / `Calendar dialog (empty)` の表示確認。
  - コンソールエラー 0（プレビューの既存 `/favicon.ico` 404 を除く）、ページエラー 0、CSP 違反 0。

- [ ] **Step 6: コミットする**

```bash
git add src/app/CalendarDialog.tsx src/app/CalendarDialog.module.css src/app/AppView.tsx src/app/AppView.module.css src/app/AppView.test.tsx src/app/App.tsx src/dev/AppSamples.tsx CLAUDE.md
git commit -m "Add CalendarDialog and wire Calendar View into App"
```
