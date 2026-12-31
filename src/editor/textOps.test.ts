import { describe, expect, it } from 'vitest';
import { parse } from '../mindmap/parser';
import {
  Replacement,
  applyReplacement,
  lineIndentLevels,
  newlineReplacement,
  offsetToLine,
  outdentReplacement,
  tabReplacement,
  wrapLines,
} from './textOps';

type Operation = (value: string, start: number, end: number) => Replacement | null;

// One '|' marks the caret, two mark a selection.
const parseMarked = (marked: string) => {
  const parts = marked.split('|');
  const start = parts[0].length;
  const end = parts.length === 3 ? start + parts[1].length : start;
  return { value: parts.join(''), start, end };
};

const run = (operation: Operation, marked: string): string | null => {
  const { value, start, end } = parseMarked(marked);
  const replacement = operation(value, start, end);
  if (!replacement) {
    return null;
  }
  const { selectionStart, selectionEnd } = replacement;
  const result = applyReplacement(value, replacement);
  const head = result.slice(0, selectionStart);
  const tail = result.slice(selectionEnd);
  return selectionStart === selectionEnd
    ? `${head}|${tail}`
    : `${head}|${result.slice(selectionStart, selectionEnd)}|${tail}`;
};

const range = (operation: Operation, marked: string) => {
  const { value, start, end } = parseMarked(marked);
  const replacement = operation(value, start, end);
  return replacement && [replacement.from, replacement.to, replacement.text];
};

describe('applyReplacement', () => {
  it('replaces the given range with the text', () =>
    expect(
      applyReplacement('abcd', { from: 1, to: 3, text: 'XYZ', selectionStart: 0, selectionEnd: 0 })
    ).toBe('aXYZd'));
});

describe('tabReplacement', () => {
  it('inserts a tab at the caret', () => expect(run(tabReplacement, 'ab|c')).toBe('ab\t|c'));
  it('replaces a single-line selection with a tab', () =>
    expect(run(tabReplacement, 'a|bc|d')).toBe('a\t|d'));
  it('inserts a tab at the end of a line that is not the last', () =>
    expect(run(tabReplacement, 'a|\nb')).toBe('a\t|\nb'));
  it('indents every line touched by a multi-line selection', () =>
    expect(run(tabReplacement, 'a\nb|b\ncc|\nd')).toBe('a\n|\tbb\n\tcc|\nd'));
  it('does not indent a line the selection only reaches at column 0', () =>
    expect(run(tabReplacement, 'a|a\nb\n|c')).toBe('|\taa\n\tb\n|c'));
  it('edits only from the first touched line to the last one', () =>
    expect(range(tabReplacement, 'x\na|a\nb|b\ny')).toEqual([2, 7, '\taa\n\tbb']));
  it('indents the whole last line when the document has no trailing newline', () =>
    expect(run(tabReplacement, 'a|a\nb|b')).toBe('|\taa\n\tbb|'));
  it('indents lines that are already indented', () =>
    expect(run(tabReplacement, '|\ta\n  b|')).toBe('|\t\ta\n\t  b|'));
  it('leaves empty lines in the selection unindented', () =>
    expect(run(tabReplacement, '|a\n\nb|')).toBe('|\ta\n\n\tb|'));
  it('indents a line that holds only whitespace', () =>
    expect(run(tabReplacement, '|a\n \nb|')).toBe('|\ta\n\t \n\tb|'));
  it('leaves the final newline out of the edit when the selection ends after it', () =>
    expect(range(tabReplacement, '|a\n|')).toEqual([0, 1, '\ta']));
  it('keeps an empty last line of the selection inside the edit', () =>
    expect(run(tabReplacement, '|a\n\n|b')).toBe('|\ta\n\n|b'));
  it('keeps the selection end after the final newline', () =>
    expect(run(tabReplacement, '|a\n|')).toBe('|\ta\n|'));
  it('leaves an empty first line unchanged without touching the next line', () =>
    expect(run(tabReplacement, '|\n|a')).toBe('|\n|a'));
  it('treats a line holding only a carriage return as empty and keeps CRLF', () =>
    expect(run(tabReplacement, '|a\r\n\r\nb|')).toBe('|\ta\r\n\r\n\tb|'));
  it('inserts a tab into an empty document', () => expect(run(tabReplacement, '|')).toBe('\t|'));
});

describe('outdentReplacement', () => {
  it('outdents one tab or up to four spaces from the caret line', () => {
    expect(run(outdentReplacement, '\t\ta|b')).toBe('\ta|b');
    expect(run(outdentReplacement, '      a|b')).toBe('  a|b');
    expect(run(outdentReplacement, '  a|b')).toBe('a|b');
  });
  it('outdents a single leading space', () => expect(run(outdentReplacement, ' a|b')).toBe('a|b'));
  it('removes only the tab when spaces follow it', () =>
    expect(run(outdentReplacement, '\t    a|')).toBe('    a|'));
  it('removes only the spaces when a tab follows them', () =>
    expect(run(outdentReplacement, '  \ta|')).toBe('\ta|'));
  it('moves the caret with its text on a line after the first', () =>
    expect(run(outdentReplacement, 'x\n\ta|b')).toBe('x\na|b'));
  it('keeps a single-line selection on the same characters', () =>
    expect(run(outdentReplacement, '\ta|bc|d')).toBe('a|bc|d'));
  it('returns null for an unindented line after the first', () =>
    expect(run(outdentReplacement, 'x\na|b')).toBeNull());
  it('leaves whitespace in the middle of a line alone', () =>
    expect(run(outdentReplacement, 'a\tb    c|')).toBeNull());
  it('outdents all selected lines and reports nothing to do as null', () => {
    expect(run(outdentReplacement, '\ta|a\n\t\tb|b')).toBe('|aa\n\tbb|');
    expect(run(outdentReplacement, 'a|b')).toBeNull();
  });
  it('outdents only the lines that are indented', () =>
    expect(run(outdentReplacement, '|a\n\tb\n\nc|')).toBe('|a\nb\n\nc|'));
  it('returns null when no selected line is indented', () =>
    expect(run(outdentReplacement, '|a\nb|')).toBeNull());
  it('edits only from the first touched line to the last one', () =>
    expect(range(outdentReplacement, 'x\n\ta|a\n\tb|b\ny')).toEqual([2, 9, 'aa\nbb']));
  it('keeps the caret at the line start when it sat inside the removed indent', () => {
    expect(run(outdentReplacement, '|\ta')).toBe('|a');
    expect(run(outdentReplacement, 'x\n  | a')).toBe('x\n|a');
  });
  it('keeps the following lines when outdenting a single line', () =>
    expect(run(outdentReplacement, '\ta|\nb')).toBe('a|\nb'));
  it('outdents the line of a caret sitting at its start', () =>
    expect(run(outdentReplacement, '\ta\n|\tb')).toBe('\ta\n|b'));
  it('does not outdent a line the selection only reaches at column 0', () => {
    expect(run(outdentReplacement, '\ta|a\n|\tb')).toBe('|aa\n|\tb');
  });
  it('returns null on an empty first line without reaching the next one', () =>
    expect(run(outdentReplacement, '|\n\ta')).toBeNull());
  it('keeps carriage returns', () =>
    expect(run(outdentReplacement, '|\ta\r\n\tb|')).toBe('|a\r\nb|'));
  it('keeps the carriage return of a line that holds only indentation', () =>
    expect(run(outdentReplacement, '\t|\r\nb')).toBe('|\r\nb'));
  it('ignores whitespace after a Unicode line separator', () =>
    expect(run(outdentReplacement, 'a\u2028\tb|')).toBeNull());
  it('returns null for an empty document', () => expect(run(outdentReplacement, '|')).toBeNull());
});

describe('newlineReplacement', () => {
  it('carries the indentation onto the new line', () => {
    expect(run(newlineReplacement, '\t\tab|')).toBe('\t\tab\n\t\t|');
    expect(run(newlineReplacement, '    ab|cd')).toBe('    ab\n    |cd');
    expect(run(newlineReplacement, 'ab|')).toBe('ab\n|');
  });
  it('carries mixed tab and space indentation', () =>
    expect(run(newlineReplacement, '\t  a|')).toBe('\t  a\n\t  |'));
  it('carries indentation that has a space before a tab', () =>
    expect(run(newlineReplacement, ' \ta|')).toBe(' \ta\n \t|'));
  it('carries indentation longer than four characters', () =>
    expect(run(newlineReplacement, '        a|')).toBe('        a\n        |'));
  it('copies the indentation of the caret line only', () =>
    expect(run(newlineReplacement, '\ta\n  b|')).toBe('\ta\n  b\n  |'));
  it('does not copy whitespace from the middle of a line', () =>
    expect(run(newlineReplacement, 'a b|')).toBe('a b\n|'));
  it('does not continue a list marker', () =>
    expect(run(newlineReplacement, '\t- a|')).toBe('\t- a\n\t|'));
  it('replaces the selection when Enter is pressed', () =>
    expect(run(newlineReplacement, '\ta|bc|d')).toBe('\ta\n\t|d'));
  it('takes the indentation of the line where a multi-line selection starts', () =>
    expect(run(newlineReplacement, '\ta|b\n  c|d')).toBe('\ta\n\t|d'));
  it('does not copy indentation that lies inside the selection', () =>
    expect(run(newlineReplacement, '|\ta|b')).toBe('\n|b'));
  it('does not copy indentation that lies after the caret', () =>
    expect(run(newlineReplacement, '\t|\ta')).toBe('\t\n\t|\ta'));
  it('takes the indentation of a line when the caret is just before its newline', () =>
    expect(run(newlineReplacement, '\ta|\nb')).toBe('\ta\n\t|\nb'));
  it('takes no indentation from the previous line when the caret is at column 0', () =>
    expect(run(newlineReplacement, '\ta\n|b')).toBe('\ta\n\n|b'));
  it('finds the caret line beyond the second line', () =>
    expect(run(newlineReplacement, 'a\n\tb\nc|')).toBe('a\n\tb\nc\n|'));
  it('does not treat a full-width space as indentation', () =>
    expect(run(newlineReplacement, '\u3000a|')).toBe('\u3000a\n|'));
  it('does not treat a carriage return as indentation', () =>
    expect(run(newlineReplacement, '\r|\n')).toBe('\r\n|\n'));
  it('inserts a bare line feed before a CRLF line ending', () =>
    expect(run(newlineReplacement, '\ta|\r\nb')).toBe('\ta\n\t|\r\nb'));
  it('takes no indentation when the caret is before a leading newline', () =>
    expect(run(newlineReplacement, '|\n\ta')).toBe('\n|\n\ta'));
});

describe('offsetToLine', () => {
  it('maps offsets to lines', () => {
    expect(offsetToLine('ab\ncd\n', 0)).toBe(0);
    expect(offsetToLine('ab\ncd\n', 3)).toBe(1);
    expect(offsetToLine('ab\ncd\n', 6)).toBe(2);
    expect(offsetToLine('ab', 99)).toBe(0);
  });
  it('keeps the offset before a newline on the earlier line', () =>
    expect(offsetToLine('ab\ncd', 2)).toBe(0));
  it('keeps offset 0 on the first line when the document starts with a newline', () =>
    expect(offsetToLine('\na', 0)).toBe(0));
  it('clamps a negative offset to the first line', () => expect(offsetToLine('a\n\n', -1)).toBe(0));
  it('clamps an offset past the end to the last line', () =>
    expect(offsetToLine('a\nb', 99)).toBe(1));
  it('counts a CRLF as one line break', () => expect(offsetToLine('a\r\nb', 3)).toBe(1));
});

describe('lineIndentLevels', () => {
  it('reports the indent level of each line', () =>
    expect(lineIndentLevels('a\n\tb\n        c\n')).toEqual([0, 1, 2, 0]));
  it('ignores carriage returns', () => expect(lineIndentLevels('a\r\n\tb\r\n')).toEqual([0, 1, 0]));
});

describe('wrapLines', () => {
  /** The document after wrapping the marked selection. */
  const wrap = (marked: string, marker = '**') => {
    const { value, start, end } = parseMarked(marked);
    return value.slice(0, start) + wrapLines(value.slice(start, end), marker) + value.slice(end);
  };

  it('wraps a plain single-line selection as a whole', () => {
    expect(wrapLines('text', '**')).toBe('**text**');
    expect(wrapLines('two words', '~~')).toBe('~~two words~~');
  });

  it('keeps the indentation outside the markers', () => {
    const result = wrap('Root\n|\tChild 1|\n\tChild 2');
    expect(result).toBe('Root\n\t**Child 1**\n\tChild 2');
    expect(parse(result)?.children).toHaveLength(2);
  });

  it('keeps a trailing newline outside the markers', () => {
    const result = wrap('|Root\n|\tChild 1');
    expect(result).toBe('**Root**\n\tChild 1');
    expect(parse(result)?.children).toHaveLength(1);
  });

  it('wraps each line of a selection that starts and ends mid-text', () => {
    const result = wrap('Root\n\tmy |Child 1\n\tChild| 2');
    expect(result).toBe('Root\n\tmy **Child 1**\n\t**Child** 2');
    expect(parse(result)?.children).toHaveLength(2);
  });

  it('keeps surrounding whitespace outside the markers', () =>
    expect(wrapLines(' \t a b \t ', '~~')).toBe(' \t ~~a b~~ \t '));

  it('leaves empty and whitespace-only lines untouched', () => {
    expect(wrapLines('a\n\n \t\nb', '**')).toBe('**a**\n\n \t\n**b**');
    expect(wrapLines('\t', '**')).toBe('\t');
    expect(wrapLines('', '**')).toBe('');
  });

  it('keeps CRLF line breaks', () =>
    expect(wrapLines('a\r\n\tb\r\n\r\n', '**')).toBe('**a**\r\n\t**b**\r\n\r\n'));
});
