// Port of the original app/scripts/parser.js (indented text to a node tree).
import Node from './node';

export interface ParseOptions {
  /** Skip lines that are struck through as a whole. */
  filterStrikeThrough?: boolean;
}

const SPACES_PER_LEVEL = 4;

/** Indent depth of a line: one tab or four spaces make one level. */
export function indentLevel(line: string): number {
  let level = 0;
  let spaces = 0;
  for (const char of line) {
    if (char === '\t' && spaces === 0) {
      level += 1;
    } else if (char === ' ') {
      spaces += 1;
      if (spaces === SPACES_PER_LEVEL) {
        level += 1;
        spaces = 0;
      }
    } else {
      break;
    }
  }
  return level;
}

/** Number of leading tabs and spaces, i.e. where the body of a line starts. */
export function bodyStart(line: string): number {
  return line.length - line.replace(/^[\t ]+/, '').length;
}

const isStruckThrough = (compactLine: string): boolean => /^~~[^~]+~~$/.test(compactLine);

/**
 * Returns the root node, or null when the text does not form a single tree.
 * Node positions are character offsets of each line body within the source.
 */
export function parse(source: string, options: ParseOptions = {}): Node | null {
  let root: Node | null = null;
  let previous: Node | null = null;
  let previousLevel = 0;
  let offset = 0;

  for (const rawLine of source.split('\n')) {
    const lineStart = offset;
    offset += rawLine.length + 1;

    const line = rawLine.replace(/\r$/, '');
    // Emptiness and strike-through are judged with all tabs and spaces removed.
    const compact = line.replace(/[\t ]/g, '');
    if (!compact) {
      continue;
    }
    const filtered = Boolean(options.filterStrikeThrough) && isStruckThrough(compact);
    const level = indentLevel(line);
    const position = lineStart + bodyStart(line);

    if (!previous) {
      // The first non-empty line must be a visible, unindented root.
      if (filtered || level !== 0) {
        return null;
      }
      root = new Node(line, position);
      previous = root;
      continue;
    }
    // Lines two or more levels deeper than the previous one are ignored.
    if (filtered || level > previousLevel + 1) {
      continue;
    }

    let parent: Node | null = previous;
    for (let up = level; up <= previousLevel; up += 1) {
      parent = parent?.parent ?? null;
    }
    if (!parent) {
      return null;
    }
    parent.add(line, position, child => {
      previous = child;
    });
    previousLevel = level;
  }
  return root;
}
