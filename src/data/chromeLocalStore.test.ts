import { describe, expect, it } from 'vitest';
import {
  ChromeLocalMindmapStore,
  createMemoryStorageArea,
  type LocalStorageArea,
} from './chromeLocalStore';

describe('ChromeLocalMindmapStore', () => {
  it('lists mindmaps from v2 contentMap', async () => {
    const storage = createMemoryStorageArea({
      contentMap: {
        '1000': { created: 1000, content: 'First', updated: 1500 },
        '2000': { created: 2000, content: 'Second', updated: 2000 },
      },
    });
    const store = new ChromeLocalMindmapStore(storage);

    const items = await store.list();
    expect(items).toHaveLength(2);
    expect(items).toContainEqual({
      id: '1000',
      content: 'First',
      created: 1000,
      updated: 1500,
    });
    expect(items).toContainEqual({
      id: '2000',
      content: 'Second',
      created: 2000,
      updated: 2000,
    });
  });

  it('returns empty array when contentMap is missing or malformed', async () => {
    const missingStore = new ChromeLocalMindmapStore(createMemoryStorageArea());
    expect(await missingStore.list()).toEqual([]);

    const nullStore = new ChromeLocalMindmapStore(
      createMemoryStorageArea({ contentMap: null }),
    );
    expect(await nullStore.list()).toEqual([]);

    const arrayStore = new ChromeLocalMindmapStore(
      createMemoryStorageArea({ contentMap: ['bad'] }),
    );
    expect(await arrayStore.list()).toEqual([]);
  });

  it('handles malformed entries in contentMap safely without throwing', async () => {
    const storage = createMemoryStorageArea({
      contentMap: {
        valid: { created: 100, content: 'Ok', updated: 200 },
        badNull: null,
        badPrimitive: 'not-an-object',
      },
    });
    const store = new ChromeLocalMindmapStore(storage);

    const items = await store.list();
    expect(items).toEqual([
      { id: 'valid', content: 'Ok', created: 100, updated: 200 },
    ]);
  });

  it('creates a mindmap with numeric timestamp id and increments on collision', async () => {
    const storage = createMemoryStorageArea();
    const store = new ChromeLocalMindmapStore(storage, () => 5000);

    const first = await store.create('Map A');
    expect(first).toEqual({
      id: '5000',
      content: 'Map A',
      created: 5000,
      updated: 5000,
    });

    const second = await store.create('Map B');
    expect(second).toEqual({
      id: '5001',
      content: 'Map B',
      created: 5001,
      updated: 5001,
    });

    const raw = await storage.get('contentMap');
    expect(raw.contentMap).toEqual({
      '5000': { created: 5000, content: 'Map A', updated: 5000 },
      '5001': { created: 5001, content: 'Map B', updated: 5001 },
    });
  });

  it('updates content and updated timestamp while preserving created', async () => {
    const storage = createMemoryStorageArea({
      contentMap: {
        '1000': { created: 1000, content: 'Old', updated: 1000 },
      },
    });
    const store = new ChromeLocalMindmapStore(storage, () => 3000);

    const result = await store.update('1000', 'New');
    expect(result).toEqual({ updated: 3000 });

    const raw = await storage.get('contentMap');
    expect(raw.contentMap).toEqual({
      '1000': { created: 1000, content: 'New', updated: 3000 },
    });
  });

  it('sets created = updated when updating an entry without created', async () => {
    const storage = createMemoryStorageArea();
    const store = new ChromeLocalMindmapStore(storage, () => 4000);

    const result = await store.update('missing', 'Fresh');
    expect(result).toEqual({ updated: 4000 });

    const raw = await storage.get('contentMap');
    expect(raw.contentMap).toEqual({
      missing: { created: 4000, content: 'Fresh', updated: 4000 },
    });
  });

  it('removes a mindmap by id', async () => {
    const storage = createMemoryStorageArea({
      contentMap: {
        '1000': { created: 1000, content: 'Keep', updated: 1000 },
        '2000': { created: 2000, content: 'Delete', updated: 2000 },
      },
    });
    const store = new ChromeLocalMindmapStore(storage);

    await store.remove('2000');
    const items = await store.list();
    expect(items).toEqual([
      { id: '1000', content: 'Keep', created: 1000, updated: 1000 },
    ]);
  });

  it('serializes concurrent mutating operations so writes never overwrite each other', async () => {
    let backing: Record<string, unknown> = {};
    const asyncStorage: LocalStorageArea = {
      async get(key: string) {
        await new Promise((r) => setTimeout(r, 5));
        return key in backing ? { [key]: structuredClone(backing[key]) } : {};
      },
      async set(items: Record<string, unknown>) {
        await new Promise((r) => setTimeout(r, 5));
        backing = { ...backing, ...structuredClone(items) };
      },
    };

    const tick = 1000;
    const store = new ChromeLocalMindmapStore(asyncStorage, () => tick);

    const [a, b] = await Promise.all([
      store.create('Concurrent A'),
      store.create('Concurrent B'),
    ]);

    expect(a.id).toBe('1000');
    expect(b.id).toBe('1001');
    const items = await store.list();
    expect(items).toHaveLength(2);
  });
});
