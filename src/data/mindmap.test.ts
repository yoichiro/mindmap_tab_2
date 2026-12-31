import { describe, expect, it } from 'vitest';
import { Mindmap, mindmapName, sortByCreatedDesc, toMillis, toMindmap } from './mindmap';

const mk = (id: string, created: number): Mindmap => ({ id, content: '', created, updated: 0 });

describe('toMillis', () => {
  it('normalises timestamps to milliseconds', () => {
    expect(toMillis(1700000000000)).toBe(1700000000000);
    expect(toMillis({ toMillis: () => 42 })).toBe(42);
    expect(toMillis(undefined)).toBe(0);
    expect(toMillis('2024')).toBe(0);
    expect(toMillis(NaN)).toBe(0);
  });

  it('calls toMillis on the timestamp itself', () => {
    class FakeTimestamp {
      constructor(private readonly seconds: number) {}
      toMillis() {
        return this.seconds * 1000;
      }
    }
    expect(toMillis(new FakeTimestamp(3))).toBe(3000);
  });

  it('keeps finite negative numbers (dates before 1970)', () => {
    expect(toMillis(-1)).toBe(-1);
    expect(toMillis({ toMillis: () => -1 })).toBe(-1);
  });

  it('maps non-finite and unusable values to 0', () => {
    expect(toMillis(Infinity)).toBe(0);
    expect(toMillis(-Infinity)).toBe(0);
    expect(toMillis({ toMillis: () => NaN })).toBe(0);
    expect(toMillis({ toMillis: () => Infinity })).toBe(0);
    expect(toMillis({ toMillis: () => '5' })).toBe(0);
    expect(toMillis({ toMillis: 5 })).toBe(0);
    expect(toMillis({})).toBe(0);
    expect(toMillis(null)).toBe(0);
  });
});

describe('toMindmap', () => {
  it('builds a mindmap from a raw document, tolerating missing fields', () => {
    expect(toMindmap('x', { content: 'a', created: 5, updated: { toMillis: () => 9 } })).toEqual({
      id: 'x',
      content: 'a',
      created: 5,
      updated: 9,
    });
    expect(toMindmap('y', { content: 123 })).toEqual({
      id: 'y',
      content: '',
      created: 0,
      updated: 0,
    });
  });

  it('takes the id from the document, not from its data, and drops unknown fields', () => {
    expect(toMindmap('doc', { id: 'other', title: 't' })).toStrictEqual({
      id: 'doc',
      content: '',
      created: 0,
      updated: 0,
    });
  });
});

describe('sortByCreatedDesc', () => {
  it('sorts newest created first without mutating', () => {
    const items = [mk('a', 1), mk('b', 3), mk('c', 2)];
    expect(sortByCreatedDesc(items).map(i => i.id)).toEqual(['b', 'c', 'a']);
    expect(items.map(i => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps the given order for equal creation times', () => {
    const items = [mk('a', 0), mk('b', 0), mk('c', 1)];
    expect(sortByCreatedDesc(items).map(i => i.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('mindmapName', () => {
  it('names a mindmap by its first line', () => {
    expect(mindmapName('Camp\n\tTent')).toBe('Camp');
    expect(mindmapName('  \nx')).toBe('Untitled');
    expect(mindmapName('')).toBe('Untitled');
  });

  it('trims the first line, including a Windows line ending', () => {
    expect(mindmapName('  Camp  \r\nTent')).toBe('Camp');
    expect(mindmapName('\r\nTent')).toBe('Untitled');
  });
});
