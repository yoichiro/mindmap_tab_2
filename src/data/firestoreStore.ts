import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDocsFromServer,
  updateDoc,
} from 'firebase/firestore';
import { Mindmap, toMindmap } from './mindmap';
import type { MindmapStore } from './store';

export class FirestoreMindmapStore implements MindmapStore {
  constructor(
    private readonly db: Firestore,
    private readonly userId: string,
    private readonly now: () => number = Date.now,
  ) {}

  async list(): Promise<Mindmap[]> {
    // getDocs would silently answer from the (empty) cache when offline, and
    // orderBy would drop documents without the field, so use neither.
    const snapshot = await getDocsFromServer(collection(this.db, 'users', this.userId, 'mindmaps'));
    return snapshot.docs.map(d => toMindmap(d.id, d.data()));
  }

  async create(content: string): Promise<Mindmap> {
    const now = this.now();
    const ref = await addDoc(collection(this.db, 'users', this.userId, 'mindmaps'), {
      content,
      created: now,
      updated: now,
    });
    return { id: ref.id, content, created: now, updated: now };
  }

  async update(id: string, content: string): Promise<{ updated: number }> {
    const now = this.now();
    await updateDoc(doc(this.db, 'users', this.userId, 'mindmaps', id), {
      content,
      updated: now,
    });
    return { updated: now };
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'users', this.userId, 'mindmaps', id));
  }
}
