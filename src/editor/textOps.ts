// Pure text operations behind the editor keys (Tab, Shift+Tab, Enter) and formatting.
import { bodyStart, indentLevel } from '../mindmap/parser';

/** One edit: replace value[from..to) with text, then select the given range. */
export interface Replacement {
  from: number;
  to: number;
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

export function applyReplacement(value: string, r: Replacement): string {
  return value.slice(0, r.from) + r.text + value.slice(r.to);
}

const lineStartOf = (value: string, offset: number): number =>
  value.slice(0, offset).lastIndexOf('\n') + 1;

const isMultiLine = (value: string, start: number, end: number): boolean =>
  value.slice(start, end).includes('\n');

/** The whole lines a selection touches, without the final newline. */
function touchedLines(value: string, start: number, end: number) {
  // A selection ending at column 0 does not touch that last line.
  const endsAtColumnZero = start < end && value[end - 1] === '\n';
  const from = lineStartOf(value, start);
  const newline = value.indexOf('\n', endsAtColumnZero ? end - 1 : end);
  const to = newline === -1 ? value.length : newline;
  return { from, to, lines: value.slice(from, to).split('\n'), endsAtColumnZero };
}

/** Replaces the touched lines and keeps them selected. */
function replaceLines(
  { from, to, endsAtColumnZero }: ReturnType<typeof touchedLines>,
  text: string
): Replacement {
  // A selection that reached the next line's start keeps doing so.
  const selectionEnd = from + text.length + (endsAtColumnZero ? 1 : 0);
  return { from, to, text, selectionStart: from, selectionEnd };
}

/** Replaces the range with the text and leaves the caret after it. */
export function insertionReplacement(from: number, to: number, text: string): Replacement {
  const caret = from + text.length;
  return { from, to, text, selectionStart: caret, selectionEnd: caret };
}

export function tabReplacement(
  value: string,
  selectionStart: number,
  selectionEnd: number
): Replacement {
  if (!isMultiLine(value, selectionStart, selectionEnd)) {
    return insertionReplacement(selectionStart, selectionEnd, '\t');
  }
  const block = touchedLines(value, selectionStart, selectionEnd);
  const indented = block.lines.map(line => (line === '' || line === '\r' ? line : `\t${line}`));
  return replaceLines(block, indented.join('\n'));
}

/** Returns null when there is nothing to outdent. */
export function outdentReplacement(
  value: string,
  selectionStart: number,
  selectionEnd: number
): Replacement | null {
  const block = touchedLines(value, selectionStart, selectionEnd);
  const text = block.lines.map(line => line.replace(/^(\t| {1,4})/, '')).join('\n');
  const removed = block.to - block.from - text.length;
  if (removed === 0) {
    return null;
  }
  if (isMultiLine(value, selectionStart, selectionEnd)) {
    return replaceLines(block, text);
  }
  // Within one line the selection stays on the same characters.
  const shift = (offset: number) => Math.max(block.from, offset - removed);
  return {
    from: block.from,
    to: block.to,
    text,
    selectionStart: shift(selectionStart),
    selectionEnd: shift(selectionEnd),
  };
}

export function newlineReplacement(
  value: string,
  selectionStart: number,
  selectionEnd: number
): Replacement {
  const beforeCaret = value.slice(lineStartOf(value, selectionStart), selectionStart);
  const indent = beforeCaret.slice(0, bodyStart(beforeCaret));
  return insertionReplacement(selectionStart, selectionEnd, `\n${indent}`);
}

/**
 * Wraps each line of a selection in the marker, since markers only work within one line.
 * Indentation and trailing whitespace stay outside, and blank lines are left alone.
 */
export function wrapLines(selected: string, marker: string): string {
  return selected
    .split('\n')
    .map(line => {
      const start = bodyStart(line);
      const body = line.slice(start).trimEnd();
      if (!body) return line;
      const tail = line.slice(start + body.length);
      return `${line.slice(0, start)}${marker}${body}${marker}${tail}`;
    })
    .join('\n');
}

/** 0-based index of the line holding the offset; out-of-range offsets are clamped. */
export function offsetToLine(value: string, offset: number): number {
  return value.slice(0, Math.max(0, offset)).split('\n').length - 1;
}

export function lineIndentLevels(value: string): number[] {
  return value.split('\n').map(indentLevel);
}
