import { describe, expect, it } from 'vitest';
import type { Mindmap } from '../data/mindmap';
import { filterMindmaps } from './historySearch';

const items: Mindmap[] = [
  { id: '1', content: 'Project Plan\n  Design\n  Launch', created: 300, updated: 300 },
  { id: '2', content: 'Grocery List\n  Apples\n  Coffee', created: 200, updated: 200 },
  { id: '3', content: 'Weekend Trip\n  Train\n  Hotel design', created: 100, updated: 100 },
];

describe('filterMindmaps', () => {
  it('returns all items when the query is empty or whitespace', () => {
    expect(filterMindmaps(items, '')).toEqual(items);
    expect(filterMindmaps(items, '   \t\n  ')).toEqual(items);
  });

  it('matches against both title and body case-insensitively', () => {
    expect(filterMindmaps(items, 'project').map(item => item.id)).toEqual(['1']);
    expect(filterMindmaps(items, 'COFFEE').map(item => item.id)).toEqual(['2']);
    expect(filterMindmaps(items, 'design').map(item => item.id)).toEqual(['1', '3']);
  });

  it('requires all whitespace-separated terms to match', () => {
    expect(filterMindmaps(items, 'design hotel').map(item => item.id)).toEqual(['3']);
    expect(filterMindmaps(items, '  project   launch  ').map(item => item.id)).toEqual(['1']);
  });

  it('returns an empty array when nothing matches', () => {
    expect(filterMindmaps(items, 'nonexistent')).toEqual([]);
    expect(filterMindmaps(items, 'project coffee')).toEqual([]);
  });
});
