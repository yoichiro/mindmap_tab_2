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
import styles from './CalendarDialog.module.css';
import { MSG } from './messages';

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

function CalendarBody({ root, today, onClose, onSelectEvent }: Omit<CalendarDialogProps, 'open'>) {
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
          <button type="button" className={styles.close} aria-label={MSG.close} onClick={onClose}>
            ×
          </button>
        </div>
      </div>

      <div className={styles.gridWrap}>
        <div className={styles.weekdays}>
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
              data-date={cell.dateKey}
              className={cell.inMonth ? styles.cell : `${styles.cell} ${styles.cellOutside}`}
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
                  {cell.events.map((event, index) => (
                    <button
                      key={`${event.position}-${index}`}
                      type="button"
                      className={`${styles.event} ${
                        event.allStrike ? styles.eventStrike : ACCENT_CLASS[event.accent]
                      }`}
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
        <CalendarBody root={root} today={today} onClose={onClose} onSelectEvent={onSelectEvent} />
      )}
    </Dialog>
  );
}
