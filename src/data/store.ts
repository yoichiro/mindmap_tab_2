// The port through which the UI reads and mutates mindmaps.
import type { Mindmap } from './mindmap';

export interface MindmapStore {
  /** Rejects when the mindmaps cannot be read. The order is unspecified. */
  list(): Promise<Mindmap[]>;
  create(content: string): Promise<Mindmap>;
  update(id: string, content: string): Promise<{ updated: number }>;
  remove(id: string): Promise<void>;
}
