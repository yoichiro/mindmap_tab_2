import type { Mindmap } from '../data/mindmap';

/** Filters mindmaps by case-insensitive AND matching across the full content. */
export function filterMindmaps(items: readonly Mindmap[], query: string): Mindmap[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...items];
  return items.filter(item => {
    const text = item.content.toLowerCase();
    return terms.every(term => text.includes(term));
  });
}
