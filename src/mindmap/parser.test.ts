import { describe, expect, it } from 'vitest';
import type Node from './node';
import { bodyStart, indentLevel, parse } from './parser';

type Shape = [string, Shape[]];

const shape = (node: Node): Shape => [node.text, node.children.map(shape)];

describe('indentLevel', () => {
  it('counts a tab or four spaces as one level', () => {
    expect(indentLevel('\t\tx')).toBe(2);
    expect(indentLevel('        x')).toBe(2);
    expect(indentLevel('   x')).toBe(0);
    expect(indentLevel('\t    x')).toBe(2);
    expect(indentLevel('  \tx')).toBe(0); // a tab after stray spaces stops counting
  });
});

describe('bodyStart', () => {
  it('counts every leading tab and space', () => {
    expect(bodyStart('x')).toBe(0);
    expect(bodyStart('  \t x')).toBe(4);
    expect(bodyStart('\t\t')).toBe(2);
    expect(bodyStart('\u3000x')).toBe(0); // a full-width space is part of the body
  });
});

describe('parse', () => {
  it('builds a tree from tab and space indentation', () => {
    expect(shape(parse('a\n\tb\n\t\tc\n    d')!)).toEqual([
      'a',
      [
        ['b', [['c', []]]],
        ['d', []],
      ],
    ]);
  });

  it('returns to an ancestor when the indent decreases by several levels', () => {
    expect(shape(parse('a\n\tb\n\t\tc\n\t\t\td\n\te')!)).toEqual([
      'a',
      [
        ['b', [['c', [['d', []]]]]],
        ['e', []],
      ],
    ]);
  });

  it('ignores a line that is two or more levels deeper than the previous one', () => {
    expect(shape(parse('a\n\t\t\tx\n\tb')!)).toEqual(['a', [['b', []]]]);
    expect(shape(parse('a\n\t\tx\n\tb')!)).toEqual(['a', [['b', []]]]); // exactly two levels
  });

  it('returns null when the first non-empty line is indented', () => {
    expect(parse('\ta\nb')).toBeNull();
    expect(parse('\ta')).toBeNull();
    expect(parse('\ta\n\tb')).toBeNull();
  });

  it('returns null when a second level-0 line appears', () => {
    expect(parse('a\nb')).toBeNull();
  });

  it('returns null for empty or whitespace-only text', () => {
    expect(parse('')).toBeNull();
    expect(parse(' \n\t\n')).toBeNull();
  });

  it('uses the first non-empty line as the root even after blank lines', () => {
    expect(shape(parse('\n\na\n\tb')!)).toEqual(['a', [['b', []]]]);
  });

  it('records where each line body starts', () => {
    const root = parse('ab\n\tcd\n    ef')!;
    expect(root.position).toBe(0);
    expect(root.children[0].position).toBe(4); // 'ab\n' + one tab
    expect(root.children[1].position).toBe(11); // 'ab\n\tcd\n' + four spaces
  });

  it('keeps positions exact across blank, ignored and CRLF lines', () => {
    const source = '\r\n  a\r\n\t\t\tx\r\n\r\n\tb';
    const root = parse(source)!;
    expect(root.position).toBe(source.indexOf('a'));
    expect(root.children[0].position).toBe(source.indexOf('b'));
  });

  it('skips lines that are entirely struck through when the filter is on', () => {
    expect(shape(parse('a\n\t~~b~~\n\tc ~~d~~', { filterStrikeThrough: true })!)).toEqual([
      'a',
      [['c d', []]],
    ]);
    expect(parse('~~a~~\n\tb', { filterStrikeThrough: true })).toBeNull();
    expect(shape(parse('a\n\t~~b~~')!)).toEqual(['a', [['b', []]]]);
    expect(shape(parse('a\n\t~~b~~ c\n\t~~d~~ e ~~f~~', { filterStrikeThrough: true })!)).toEqual([
      'a',
      [
        ['b c', []],
        ['d e f', []],
      ],
    ]);
  });

  it('returns null when the first non-empty line is filtered out, even if another could be a root', () => {
    expect(parse('\n~~a~~\nb', { filterStrikeThrough: true })).toBeNull();
  });

  it('treats CRLF like LF', () => {
    expect(shape(parse('a\r\n\tb\r\n\r\n\tc\r\n')!)).toEqual([
      'a',
      [
        ['b', []],
        ['c', []],
      ],
    ]);
  });

  it('keeps a line holding only a full-width space as an empty node', () => {
    expect(shape(parse('a\n\t\u3000')!)).toEqual(['a', [['', []]]]);
  });

  it('exposes parent and source on nodes', () => {
    const root = parse('a\n\t**b**')!;
    expect(root.children[0].parent).toBe(root);
    expect(root.parent).toBeNull();
    expect(root.children[0].source).toBe('**b**');
  });
});
