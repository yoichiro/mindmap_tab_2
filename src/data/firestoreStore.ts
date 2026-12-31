import { collection, Firestore, getDocsFromServer } from 'firebase/firestore';
import { Mindmap, toMindmap } from './mindmap';
import type { MindmapStore } from './store';

export class FirestoreMindmapStore implements MindmapStore {
  constructor(
    private readonly db: Firestore,
    private readonly userId: string
  ) {}

  async list(): Promise<Mindmap[]> {
    // getDocs would silently answer from the (empty) cache when offline, and
    // orderBy would drop documents without the field, so use neither.
    const snapshot = await getDocsFromServer(collection(this.db, 'users', this.userId, 'mindmaps'));
    return snapshot.docs.map(doc => toMindmap(doc.id, doc.data()));
  }
}
