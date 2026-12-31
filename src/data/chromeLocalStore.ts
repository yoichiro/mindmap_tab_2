import { Mindmap, toMindmap } from './mindmap';
import type { MindmapStore } from './store';

const CONTENT_MAP_KEY = 'contentMap';

export interface LocalStorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

interface StoredEntry {
  created: number;
  content: string;
  updated: number;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createMemoryStorageArea(
  initial: Record<string, unknown> = {},
): LocalStorageArea {
  let store: Record<string, unknown> = { ...initial };
  return {
    async get(key: string): Promise<Record<string, unknown>> {
      return key in store ? { [key]: store[key] } : {};
    },
    async set(items: Record<string, unknown>): Promise<void> {
      store = { ...store, ...items };
    },
  };
}

export class ChromeLocalMindmapStore implements MindmapStore {
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly storage: LocalStorageArea,
    private readonly now: () => number = Date.now,
  ) {}

  async list(): Promise<Mindmap[]> {
    const map = await this.readContentMap();
    const items: Mindmap[] = [];
    for (const [id, entry] of Object.entries(map)) {
      if (isPlainRecord(entry)) {
        items.push(toMindmap(id, entry));
      }
    }
    return items;
  }

  create(content: string): Promise<Mindmap> {
    return this.enqueue(async () => {
      const map = await this.readContentMap();
      let created = this.now();
      while (String(created) in map) {
        created += 1;
      }
      const id = String(created);
      const entry: StoredEntry = { created, content, updated: created };
      await this.writeContentMap({ ...map, [id]: entry });
      return { id, content, created, updated: created };
    });
  }

  update(id: string, content: string): Promise<{ updated: number }> {
    return this.enqueue(async () => {
      const map = await this.readContentMap();
      const updated = this.now();
      const existing = map[id];
      const created =
        isPlainRecord(existing) && typeof existing.created === 'number'
          ? existing.created
          : updated;
      const entry: StoredEntry = { created, content, updated };
      await this.writeContentMap({ ...map, [id]: entry });
      return { updated };
    });
  }

  remove(id: string): Promise<void> {
    return this.enqueue(async () => {
      const map = await this.readContentMap();
      const next = { ...map };
      delete next[id];
      await this.writeContentMap(next);
    });
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    // Chain onto the queue regardless of prior rejection so one failure does not stall later writes.
    const next = this.writeQueue.then(fn, fn);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  private async readContentMap(): Promise<Record<string, unknown>> {
    const result = await this.storage.get(CONTENT_MAP_KEY);
    const raw = result?.[CONTENT_MAP_KEY];
    return isPlainRecord(raw) ? raw : {};
  }

  private async writeContentMap(map: Record<string, unknown>): Promise<void> {
    await this.storage.set({ [CONTENT_MAP_KEY]: map });
  }
}
