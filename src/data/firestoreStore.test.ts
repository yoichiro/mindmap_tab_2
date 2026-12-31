import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';
import { FirestoreMindmapStore } from './firestoreStore';

const mockCollection = vi.fn();
const mockDoc = vi.fn();
const mockGetDocsFromServer = vi.fn();
const mockAddDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockDeleteDoc = vi.fn();

vi.mock('firebase/firestore', () => ({
  collection: (...args: unknown[]) => mockCollection(...args),
  doc: (...args: unknown[]) => mockDoc(...args),
  getDocsFromServer: (...args: unknown[]) => mockGetDocsFromServer(...args),
  addDoc: (...args: unknown[]) => mockAddDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
}));

describe('FirestoreMindmapStore', () => {
  const db = {} as Firestore;
  const userId = 'user-123';

  beforeEach(() => {
    vi.clearAllMocks();
    mockCollection.mockReturnValue('mindmaps-col-ref');
    mockDoc.mockReturnValue('mindmap-doc-ref');
  });

  it('lists mindmaps from server', async () => {
    mockGetDocsFromServer.mockResolvedValue({
      docs: [
        {
          id: 'doc-1',
          data: () => ({ content: 'Hello', created: 100, updated: 200 }),
        },
      ],
    });

    const store = new FirestoreMindmapStore(db, userId);
    const items = await store.list();

    expect(mockCollection).toHaveBeenCalledWith(db, 'users', userId, 'mindmaps');
    expect(mockGetDocsFromServer).toHaveBeenCalledWith('mindmaps-col-ref');
    expect(items).toEqual([
      { id: 'doc-1', content: 'Hello', created: 100, updated: 200 },
    ]);
  });

  it('creates a mindmap and returns it with generated id', async () => {
    mockAddDoc.mockResolvedValue({ id: 'new-doc-id' });
    const store = new FirestoreMindmapStore(db, userId, () => 5000);

    const created = await store.create('New Map');

    expect(mockCollection).toHaveBeenCalledWith(db, 'users', userId, 'mindmaps');
    expect(mockAddDoc).toHaveBeenCalledWith('mindmaps-col-ref', {
      content: 'New Map',
      created: 5000,
      updated: 5000,
    });
    expect(created).toEqual({
      id: 'new-doc-id',
      content: 'New Map',
      created: 5000,
      updated: 5000,
    });
  });

  it('updates a mindmap and returns updated timestamp', async () => {
    mockUpdateDoc.mockResolvedValue(undefined);
    const store = new FirestoreMindmapStore(db, userId, () => 6000);

    const result = await store.update('doc-1', 'Updated Map');

    expect(mockDoc).toHaveBeenCalledWith(db, 'users', userId, 'mindmaps', 'doc-1');
    expect(mockUpdateDoc).toHaveBeenCalledWith('mindmap-doc-ref', {
      content: 'Updated Map',
      updated: 6000,
    });
    expect(result).toEqual({ updated: 6000 });
  });

  it('removes a mindmap by id', async () => {
    mockDeleteDoc.mockResolvedValue(undefined);
    const store = new FirestoreMindmapStore(db, userId);

    await store.remove('doc-1');

    expect(mockDoc).toHaveBeenCalledWith(db, 'users', userId, 'mindmaps', 'doc-1');
    expect(mockDeleteDoc).toHaveBeenCalledWith('mindmap-doc-ref');
  });
});
