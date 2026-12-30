// Firebase Firestore services for Mindmaps
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
// import {
//   ref,
//   set,
//   get,
//   push,
//   remove,
//   onValue,
//   off,
//   DatabaseReference,
//   DataSnapshot,
// } from 'firebase/database';
import { db } from './config';

// =============================================================================
// Firestore-based Mindmap Operations
// =============================================================================

// Firestoreの 'mindmaps' コレクションにあるドキュメントの型
export interface Mindmap {
  id: string; // Firestore document ID
  content: string;
  created: Timestamp;
  updated: Timestamp;
}

/**
 * Get all mindmaps for a user, ordered by update time.
 * @param userId - The user's ID.
 * @returns A promise that resolves to an array of mindmaps.
 */
export const getPrivateMindmaps = async (userId: string): Promise<Mindmap[]> => {
  if (!userId) return [];
  try {
    const mindmapsCollectionRef = collection(db, 'users', userId, 'mindmaps');
    const q = query(mindmapsCollectionRef, orderBy('updated', 'desc'));
    const querySnapshot = await getDocs(q);
    const mindmaps = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...(doc.data() as Omit<Mindmap, 'id'>),
    }));
    return mindmaps;
  } catch (error) {
    console.error("Error fetching mindmaps: ", error);
    return [];
  }
};

/**
 * Listen for real-time updates to a user's mindmaps.
 * @param userId - The user's ID.
 * @param callback - Function to call with the updated mindmaps.
 * @returns An unsubscribe function.
 */
export const listenToPrivateMindmaps = (
  userId: string,
  callback: (mindmaps: Mindmap[]) => void
): Unsubscribe => {
  if (!userId) return () => {};
  const mindmapsCollectionRef = collection(db, 'users', userId, 'mindmaps');
  const q = query(mindmapsCollectionRef, orderBy('updated', 'desc'));

  const unsubscribe = onSnapshot(q, (querySnapshot) => {
    const mindmaps = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...(doc.data() as Omit<Mindmap, 'id'>),
    }));
    callback(mindmaps);
  }, (error) => {
    console.error("Error listening to mindmaps: ", error);
  });

  return unsubscribe;
};

/**
 * Save a new mindmap for a user.
 * @param userId - The user's ID.
 * @param content - The initial content of the mindmap.
 * @returns A promise that resolves to the new mindmap's ID.
 */
export const savePrivateMindmap = async (
  userId: string,
  content: string
): Promise<string> => {
  if (!userId) throw new Error('User ID is required to save a mindmap.');
  try {
    const mindmapsCollectionRef = collection(db, 'users', userId, 'mindmaps');
    const newDocRef = await addDoc(mindmapsCollectionRef, {
      content,
      created: serverTimestamp(),
      updated: serverTimestamp(),
    });
    return newDocRef.id;
  } catch (error) {
    console.error("Error saving mindmap: ", error);
    throw error;
  }
};

/**
 * Update an existing mindmap.
 * @param userId - The user's ID.
 * @param mindmapId - The ID of the mindmap to update.
 * @param content - The new content for the mindmap.
 */
export const updatePrivateMindmap = async (
  userId: string,
  mindmapId: string,
  content: string
): Promise<void> => {
  if (!userId || !mindmapId) throw new Error('User ID and Mindmap ID are required.');
  try {
    const mindmapDocRef = doc(db, 'users', userId, 'mindmaps', mindmapId);
    await updateDoc(mindmapDocRef, {
      content,
      updated: serverTimestamp(),
    });
  } catch (error) {
    console.error("Error updating mindmap: ", error);
    throw error;
  }
};

/**
 * Delete a mindmap.
 * @param userId - The user's ID.
 * @param mindmapId - The ID of the mindmap to delete.
 */
export const deletePrivateMindmap = async (
  userId: string,
  mindmapId: string
): Promise<void> => {
  if (!userId || !mindmapId) throw new Error('User ID and Mindmap ID are required.');
  try {
    const mindmapDocRef = doc(db, 'users', userId, 'mindmaps', mindmapId);
    await deleteDoc(mindmapDocRef);
  } catch (error) {
    console.error("Error deleting mindmap: ", error);
    throw error;
  }
};

// =============================================================================
// Unused Realtime Database code (commented out for reference)
// =============================================================================

/*
// Generic database operations
export const writeData = async (path: string, data: any): Promise<void> => {
  const dbRef = ref(database, path);
  await set(dbRef, data);
};

export const readData = async (path: string): Promise<any> => {
  const dbRef = ref(database, path);
  console.log(`Reading data from path: ${path}`);
  const snapshot = await get(dbRef);
  return snapshot.exists() ? snapshot.val() : null;
};

export const pushData = async (path: string, data: any): Promise<string> => {
  const dbRef = ref(database, path);
  const newRef = await push(dbRef, data);
  return newRef.key!;
};

export const deleteData = async (path: string): Promise<void> => {
  const dbRef = ref(database, path);
  await remove(dbRef);
};

// Listen to data changes
export const listenToData = (
  path: string,
  callback: (snapshot: DataSnapshot) => void
): DatabaseReference => {
  const dbRef = ref(database, path);
  onValue(dbRef, callback);
  return dbRef;
};

export const stopListening = (dbRef: DatabaseReference): void => {
  off(dbRef);
};

// User-specific operations
export const writeUserData = async (userId: string, path: string, data: any): Promise<void> => {
  await writeData(`users/${userId}/${path}`, data);
};

export const readUserData = async (userId: string, path: string): Promise<any> => {
  return await readData(`users/${userId}/${path}`);
};

export const pushUserData = async (userId: string, path: string, data: any): Promise<string> => {
  return await pushData(`users/${userId}/${path}`, data);
};

export const deleteUserData = async (userId: string, path: string): Promise<void> => {
  await deleteData(`users/${userId}/${path}`);
};

export const listenToUserData = (
  userId: string,
  path: string,
  callback: (snapshot: DataSnapshot) => void
): DatabaseReference => {
  return listenToData(`users/${userId}/${path}`, callback);
};

// Mindmap-specific operations
export interface MindmapData {
  id: string;
  title: string;
  nodes: any[];
  connections: any[];
  createdAt: number;
  updatedAt: number;
}

export const saveMindmap = async (
  userId: string,
  mindmapData: Omit<MindmapData, 'id'>
): Promise<string> => {
  const data = {
    ...mindmapData,
    updatedAt: Date.now(),
  };
  return await pushUserData(userId, 'mindmaps', data);
};

export const updateMindmap = async (
  userId: string,
  mindmapId: string,
  mindmapData: Partial<MindmapData>
): Promise<void> => {
  const data = {
    ...mindmapData,
    updatedAt: Date.now(),
  };
  await writeUserData(userId, `mindmaps/${mindmapId}`, data);
};

export const getMindmap = async (
  userId: string,
  mindmapId: string
): Promise<MindmapData | null> => {
  return await readUserData(userId, `mindmaps/${mindmapId}`);
};

export const getUserMindmaps = async (
  userId: string
): Promise<Record<string, MindmapData> | null> => {
  return await readUserData(userId, 'mindmaps');
};

export const deleteMindmap = async (userId: string, mindmapId: string): Promise<void> => {
  await deleteUserData(userId, `mindmaps/${mindmapId}`);
};

export const listenToUserMindmaps = (
  userId: string,
  callback: (snapshot: DataSnapshot) => void
): DatabaseReference => {
  return listenToUserData(userId, 'mindmaps', callback);
};
*/