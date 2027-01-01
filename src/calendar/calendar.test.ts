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

    expect(
      events.map(e => ({
        dateKey: e.dateKey,
        title: e.title,
        accent: e.accent,
        allStrike: e.allStrike,
      }))
    ).toEqual([
      {
        dateKey: '2026-12-15',
        title: '2026/12/15 Root milestone',
        accent: 'root',
        allStrike: false,
      },
      { dateKey: '2026-12-20', title: 'Trip 12/20 Flight', accent: 'branch0', allStrike: false },
      {
        dateKey: '2026-12-21',
        title: 'Work 2026-12-21 Old task',
        accent: 'branch1',
        allStrike: true,
      },
      {
        dateKey: '2026-12-22',
        title: 'Work 2026-12-22 Partial task',
        accent: 'branch1',
        allStrike: false,
      },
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
    const cells = buildMonthGrid({ year: 2026, month: 2 }, [], { year: 2026, month: 2, day: 14 });
    expect(cells).toHaveLength(28);
    expect(cells[0].dateKey).toBe('2026-02-01');
    expect(cells[27].dateKey).toBe('2026-02-28');
    expect(cells.every(c => c.inMonth)).toBe(true);
    expect(cells.filter(c => c.isToday).map(c => c.dateKey)).toEqual(['2026-02-14']);
  });

  it('builds 5 weeks for December 2026 and preserves event order within each day', () => {
    const text = ['Trip', '\t12/20 First', '\t12/20 Second', '\t2027/1/2 Next year'].join('\n');
    const root = parse(text, defaultSettings);
    const events = extractCalendarEvents(root, 2026);
    const cells = buildMonthGrid({ year: 2026, month: 12 }, events, {
      year: 2026,
      month: 12,
      day: 20,
    });
    expect(cells).toHaveLength(35);
    expect(cells[0].dateKey).toBe('2026-11-29');
    expect(cells[0].inMonth).toBe(false);
    expect(cells[34].dateKey).toBe('2027-01-02');
    expect(cells[34].inMonth).toBe(false);
    expect(cells[34].events.map(e => e.title)).toEqual(['2027/1/2 Next year']);
    const dec20 = cells.find(c => c.dateKey === '2026-12-20');
    expect(dec20?.isToday).toBe(true);
    expect(dec20?.events.map(e => e.title)).toEqual(['12/20 First', '12/20 Second']);
  });

  it('builds 6 weeks for August 2026 (starts Saturday, 31 days)', () => {
    const cells = buildMonthGrid({ year: 2026, month: 8 }, [], { year: 2026, month: 8, day: 1 });
    expect(cells).toHaveLength(42);
    expect(cells[0].dateKey).toBe('2026-07-26');
    expect(cells[6].dateKey).toBe('2026-08-01');
    expect(cells[36].dateKey).toBe('2026-08-31');
    expect(cells[41].dateKey).toBe('2026-09-05');
  });
});
