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
  /(?<!\d)(?:(\d{4})\/(\d{1,2})\/(\d{1,2})|(\d{4})-(\d{1,2})-(\d{1,2})|(?<!\/)(\d{1,2})\/(\d{1,2})(?!\/))(?!\d)/g;

const BRANCH_ACCENTS: readonly EventAccent[] = ['branch0', 'branch1', 'branch2', 'branch3'];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 9999) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  return true;
}

export function todayDate(now: Date = new Date()): CalendarDate {
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

export function formatDateKey(date: CalendarDate): string {
  const y = String(date.year).padStart(4, '0');
  const m = String(date.month).padStart(2, '0');
  const d = String(date.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateFromText(text: string, currentYear: number): CalendarDate | null {
  DATE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = DATE_PATTERN.exec(text);
  while (match !== null) {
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
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    match = DATE_PATTERN.exec(text);
  }
  return null;
}

function buildEventTitle(node: Node): string {
  if (node.parent === null) {
    return node.text;
  }
  const parts: string[] = [];
  let current: Node | null = node;
  while (current !== null && current.parent !== null) {
    parts.push(current.text);
    current = current.parent;
  }
  parts.reverse();
  return parts.join(' ');
}

function resolveEventAccent(node: Node, root: Node): EventAccent {
  if (node.parent === null) {
    return 'root';
  }
  let topBranch: Node = node;
  while (topBranch.parent !== null && topBranch.parent !== root) {
    topBranch = topBranch.parent;
  }
  const index = root.children.indexOf(topBranch);
  if (index < 0) {
    return 'branch0';
  }
  return BRANCH_ACCENTS[index % BRANCH_ACCENTS.length];
}

function isAllStrikeThrough(node: Node): boolean {
  const nonEmptyTokens = node.tokens.filter(token => token.text.trim().length > 0);
  return nonEmptyTokens.length > 0 && nonEmptyTokens.every(token => token.isStrikeThrough());
}

export function extractCalendarEvents(root: Node | null, currentYear: number): CalendarEvent[] {
  if (root === null) {
    return [];
  }
  const events: CalendarEvent[] = [];
  Node.visit(root, node => {
    const date = parseDateFromText(node.text, currentYear);
    if (date === null) {
      return;
    }
    const dateKey = formatDateKey(date);
    events.push({
      id: `${node.position}:${dateKey}`,
      date,
      dateKey,
      title: buildEventTitle(node),
      position: node.position,
      accent: resolveEventAccent(node, root),
      allStrike: isAllStrikeThrough(node),
    });
  });
  return events;
}

export function shiftMonth(month: CalendarMonth, delta: number): CalendarMonth {
  const totalMonths = month.year * 12 + (month.month - 1) + delta;
  const year = Math.floor(totalMonths / 12);
  const m = ((totalMonths % 12) + 12) % 12;
  return { year, month: m + 1 };
}

export function formatMonthTitle(month: CalendarMonth): string {
  return `${MONTH_NAMES[month.month - 1]} ${month.year}`;
}

export function buildMonthGrid(
  month: CalendarMonth,
  events: readonly CalendarEvent[],
  today: CalendarDate
): CalendarCell[] {
  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const list = eventsByDate.get(event.dateKey);
    if (list) {
      list.push(event);
    } else {
      eventsByDate.set(event.dateKey, [event]);
    }
  }

  const todayKey = formatDateKey(today);
  const firstDayOfMonth = new Date(month.year, month.month - 1, 1);
  const startOffset = firstDayOfMonth.getDay(); // 0 (Sun) .. 6 (Sat)
  const totalDaysInMonth = daysInMonth(month.year, month.month);
  const totalCells = Math.ceil((startOffset + totalDaysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(month.year, month.month - 1, 1 - startOffset + i);
    const date: CalendarDate = {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
    };
    const dateKey = formatDateKey(date);
    cells.push({
      date,
      dateKey,
      inMonth: date.year === month.year && date.month === month.month,
      isToday: dateKey === todayKey,
      events: eventsByDate.get(dateKey) ?? [],
    });
  }
  return cells;
}
