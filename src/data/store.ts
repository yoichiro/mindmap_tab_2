// The port through which the UI reads mindmaps. Saving, removing and
// subscribing will be added here.
import type { Mindmap } from './mindmap';

export interface MindmapStore {
  /** Rejects when the mindmaps cannot be read. The order is unspecified. */
  list(): Promise<Mindmap[]>;
}
