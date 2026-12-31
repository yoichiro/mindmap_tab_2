import { describe, expect, it } from 'vitest';
import {
  changesText,
  columnX,
  keyAction,
  type KeyInput,
  revealCaret,
  revealScroll,
  selectionInsertion,
  toTextareaOffset,
} from './editorLogic';

const key = (name: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  key: name,
  keyCode: 0,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  isComposing: false,
  ...extra,
});

describe('keyAction', () => {
  it('maps Tab, Shift+Tab and Enter to their edits', () => {
    expect(keyAction(key('Tab'), false).action).toBe('tab');
    expect(keyAction(key('Tab', { shiftKey: true }), false).action).toBe('outdent');
    expect(keyAction(key('Enter'), false).action).toBe('newline');
    expect(keyAction(key('a'), false).action).toBeNull();
  });

  it('leaves shortcuts with Ctrl, Alt or Meta to the browser', () => {
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey'] as const) {
      expect(keyAction(key('Tab', { [modifier]: true }), false).action).toBeNull();
      expect(keyAction(key('Enter', { [modifier]: true }), false).action).toBeNull();
    }
  });

  it('leaves keys to the browser while composing', () => {
    expect(keyAction(key('Tab', { isComposing: true }), false).action).toBeNull();
    expect(keyAction(key('Enter', { keyCode: 229 }), false).action).toBeNull();
  });

  it('cancels the escape on a key taken by the IME', () => {
    expect(keyAction(key('a', { isComposing: true }), true).escaped).toBe(false);
    expect(keyAction(key('Process', { keyCode: 229 }), true).escaped).toBe(false);
  });

  it('does not arm the escape by cancelling a composition', () => {
    expect(keyAction(key('Escape', { isComposing: true }), false).escaped).toBe(false);
  });

  it('lets the Tab right after Esc move the focus, once', () => {
    const { escaped } = keyAction(key('Escape'), false);
    expect(escaped).toBe(true);
    expect(keyAction(key('Tab'), escaped)).toEqual({ action: null, escaped: false });
    expect(keyAction(key('Tab', { shiftKey: true }), escaped).action).toBeNull();
  });

  it('keeps the escape while only modifiers are pressed', () => {
    for (const name of ['Shift', 'Control', 'Alt', 'Meta']) {
      expect(keyAction(key(name), true).escaped).toBe(true);
      expect(keyAction(key(name), false).escaped).toBe(false);
    }
  });

  it('cancels the escape on any other key', () => {
    expect(keyAction(key('a'), true).escaped).toBe(false);
    expect(keyAction(key('ArrowDown'), true).escaped).toBe(false);
  });
});

describe('changesText', () => {
  it('tells whether applying the replacement alters the value', () => {
    expect(changesText('a\n\n', { from: 0, to: 2, text: 'a\n' })).toBe(false);
    expect(changesText('ab', { from: 1, to: 1, text: '' })).toBe(false);
    expect(changesText('ab', { from: 1, to: 1, text: '\t' })).toBe(true);
    expect(changesText('\t', { from: 0, to: 1, text: '' })).toBe(true);
  });
});

describe('toTextareaOffset', () => {
  it('discounts the carriage returns a textarea drops', () => {
    expect(toTextareaOffset('a\r\nb\r\nc', 6)).toBe(4);
    expect(toTextareaOffset('a\nb', 2)).toBe(2);
    expect(toTextareaOffset('a\rb', 2)).toBe(2);
  });

  it('clamps to the text', () => {
    expect(toTextareaOffset('abcdef', -2)).toBe(0);
    expect(toTextareaOffset('a\r\nb', 99)).toBe(3);
  });
});

describe('selectionInsertion', () => {
  it('counts the inserted text as the textarea holds it, with LF line ends', () => {
    expect(selectionInsertion(1, 1, 'x\r\ny\rz')).toEqual({
      from: 1,
      to: 1,
      text: 'x\ny\nz',
      selectionStart: 6,
      selectionEnd: 6,
    });
  });
});

describe('columnX', () => {
  const measure = (text: string) => text.length * 10;

  it('measures plain text', () => expect(columnX('abc', measure, 40)).toBe(30));
  it('advances each tab to the next tab stop', () => {
    expect(columnX('\t', measure, 40)).toBe(40);
    expect(columnX('a\t', measure, 40)).toBe(40);
    expect(columnX('abcd\tb', measure, 40)).toBe(90);
  });
});

describe('revealCaret', () => {
  // Line n spans 10 + 25n to 35 + 25n in the content.
  const view = { scrollTop: 100, scrollLeft: 300, width: 400, height: 300 };
  const caret = { line: 8, x: 500 };

  it('leaves the view alone when the caret is visible, however close to an edge', () => {
    expect(revealCaret(caret, view)).toEqual({ scrollTop: 100, scrollLeft: 300 });
    expect(revealCaret({ line: 8, x: 300 }, view).scrollLeft).toBe(300);
    expect(revealCaret({ line: 8, x: 698 }, view).scrollLeft).toBe(300);
    expect(revealCaret({ line: 14, x: 500 }, view).scrollTop).toBe(100);
    expect(revealCaret(caret, { ...view, scrollTop: 210 }).scrollTop).toBe(210);
    expect(revealCaret({ line: 14, x: 500 }, { ...view, scrollTop: 85 }).scrollTop).toBe(85);
  });

  it('scrolls down to a line below the view, keeping the bottom padding', () =>
    expect(revealCaret({ line: 15, x: 500 }, view).scrollTop).toBe(120));

  it('scrolls up to a line above the view, keeping the top padding', () =>
    expect(revealCaret({ line: 2, x: 500 }, view).scrollTop).toBe(50));

  it('returns to the line start when the caret left of the view fits from there', () => {
    expect(revealCaret({ line: 8, x: 100 }, view).scrollLeft).toBe(0);
    expect(revealCaret({ line: 8, x: 15 }, view).scrollLeft).toBe(0);
  });

  it('puts a caret beyond the right edge just inside it', () => {
    expect(revealCaret({ line: 8, x: 699 }, view).scrollLeft).toBe(319);
    expect(revealCaret({ line: 8, x: 1000 }, { ...view, scrollLeft: 0 }).scrollLeft).toBe(620);
  });

  it('leaves the view alone when there is no single caret to follow', () =>
    expect(revealCaret(null, view)).toEqual({ scrollTop: 100, scrollLeft: 300 }));
});

describe('revealScroll', () => {
  it('keeps the scroll when the span is already visible', () =>
    expect(revealScroll(50, 20, 10, 100)).toBe(10));
  it('scrolls back to a span before the view', () => expect(revealScroll(5, 20, 40, 100)).toBe(5));
  it('scrolls forward just enough for a span after the view', () =>
    expect(revealScroll(200, 20, 0, 100)).toBe(120));
});
