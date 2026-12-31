// Pure decisions behind the editor component.
import { insertionReplacement, type Replacement } from './textOps';

export interface KeyInput {
  key: string;
  keyCode: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  isComposing: boolean;
}

export type EditAction = 'tab' | 'outdent' | 'newline';

export interface KeyResult {
  /** The edit to make, or null to leave the key to the browser. */
  action: EditAction | null;
  /** Whether the next Tab moves the focus out of the editor. */
  escaped: boolean;
}

const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta'];

export function keyAction(input: KeyInput, escaped: boolean): KeyResult {
  if (MODIFIERS.includes(input.key)) {
    return { action: null, escaped };
  }
  // A key taken by the IME is left to it, and counts as another key after Esc.
  if (input.isComposing || input.keyCode === 229) {
    return { action: null, escaped: false };
  }
  if (input.key === 'Escape') {
    return { action: null, escaped: true };
  }
  const shortcut = input.ctrlKey || input.altKey || input.metaKey;
  let action: EditAction | null = null;
  if (!shortcut && input.key === 'Tab' && !escaped) {
    action = input.shiftKey ? 'outdent' : 'tab';
  } else if (!shortcut && input.key === 'Enter') {
    action = 'newline';
  }
  return { action, escaped: false };
}

/** False for an edit that would only add an empty undo step. */
export function changesText(
  value: string,
  { from, to, text }: Pick<Replacement, 'from' | 'to' | 'text'>
): boolean {
  return value.slice(from, to) !== text;
}

/** A textarea holds LF line ends only. */
export function toTextareaText(source: string): string {
  return source.replace(/\r\n?/g, '\n');
}

/** Replaces the selection with the text, leaving the caret after what the textarea will hold. */
export function selectionInsertion(from: number, to: number, text: string): Replacement {
  return insertionReplacement(from, to, toTextareaText(text));
}

/** Converts an offset in the source into one in the textarea, which holds LF line ends only. */
export function toTextareaOffset(source: string, offset: number): number {
  const head = source.slice(0, Math.max(0, offset));
  return head.length - (head.match(/\r\n/g)?.length ?? 0);
}

/** Horizontal position of the end of the text, with tab stops every tabWidth pixels. */
export function columnX(text: string, measure: (part: string) => number, tabWidth: number): number {
  const [first, ...rest] = text.split('\t');
  return rest.reduce(
    (x, part) => (Math.floor(x / tabWidth) + 1) * tabWidth + measure(part),
    measure(first)
  );
}

/** The smallest scroll position change that shows the span [start, start + size). */
export function revealScroll(start: number, size: number, scroll: number, view: number): number {
  if (start < scroll) {
    return start;
  }
  return start + size > scroll + view ? start + size - view : scroll;
}

// Must match the line height and top padding in Editor.module.css.
export const LINE_HEIGHT = 25;
export const PADDING_TOP = 10;
// Room kept beside a caret that had to be scrolled to.
const REVEAL_MARGIN = 20;
const CARET_WIDTH = 2;

export interface Scroll {
  scrollTop: number;
  scrollLeft: number;
}

export interface Viewport extends Scroll {
  width: number;
  height: number;
}

/**
 * The scroll position that shows the caret, unchanged on each axis where it is already visible.
 * A null caret (a range stays selected) keeps the view as it is.
 */
export function revealCaret(caret: { line: number; x: number } | null, view: Viewport): Scroll {
  const { scrollTop, scrollLeft, width, height } = view;
  if (!caret) {
    return { scrollTop, scrollLeft };
  }
  const top = caret.line * LINE_HEIGHT;
  const seenVertically =
    top + PADDING_TOP >= scrollTop && top + PADDING_TOP + LINE_HEIGHT <= scrollTop + height;
  const seenHorizontally = caret.x >= scrollLeft && caret.x + CARET_WIDTH <= scrollLeft + width;
  return {
    scrollTop: seenVertically
      ? scrollTop
      : revealScroll(top, LINE_HEIGHT + 2 * PADDING_TOP, scrollTop, height),
    // Measured from the left edge, so the line start shows whenever the caret fits beside it.
    scrollLeft: seenHorizontally
      ? scrollLeft
      : revealScroll(Math.max(0, caret.x - REVEAL_MARGIN), 2 * REVEAL_MARGIN, 0, width),
  };
}
