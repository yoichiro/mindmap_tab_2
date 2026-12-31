// The mindmap record used by the UI, independent of where it is stored.
export interface Mindmap {
  id: string;
  content: string;
  created: number; // milliseconds since the epoch, 0 when unknown
  updated: number; // milliseconds since the epoch, 0 when unknown
}

/**
 * Normalises a stored time (number of milliseconds or Firestore Timestamp) to
 * milliseconds. Anything else, including non-finite numbers, gives 0.
 */
export function toMillis(value: unknown): number {
  // A Timestamp's toMillis() relies on `this`, so call it on the value itself.
  const millis =
    typeof (value as { toMillis?: unknown } | null | undefined)?.toMillis === 'function'
      ? (value as { toMillis(): unknown }).toMillis()
      : value;
  return typeof millis === 'number' && Number.isFinite(millis) ? millis : 0;
}

export function toMindmap(id: string, data: Record<string, unknown>): Mindmap {
  return {
    id,
    content: typeof data.content === 'string' ? data.content : '',
    created: toMillis(data.created),
    updated: toMillis(data.updated),
  };
}

export function sortByCreatedDesc(items: readonly Mindmap[]): Mindmap[] {
  return [...items].sort((a, b) => b.created - a.created);
}

/** The name of a mindmap is the first line of its content. */
export function mindmapName(content: string): string {
  return content.split('\n')[0].trim() || 'Untitled';
}
