// Firebase configuration
import { initializeApp } from 'firebase/app';
// Auth values must come from the web-extension entry point; see imports.test.ts.
import { getAuth } from 'firebase/auth/web-extension';
import type { Auth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Firebase config object of the mindmap-tab project (public client identifiers)
const firebaseConfig = {
  apiKey: 'AIzaSyAbjsDMgjpBwLS08BADaLletx2gr1z80-k',
  authDomain: 'mindmap-tab.firebaseapp.com',
  projectId: 'mindmap-tab',
  storageBucket: 'mindmap-tab.firebasestorage.app',
  messagingSenderId: '478811444852',
  appId: '1:478811444852:web:c0e49c0a020aa500a5a321',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Authentication and get a reference to the service
export const auth: Auth = getAuth(app);

// Initialize Firestore and get a reference to the service
// Connect to the named database 'mindmap-tab', not '(default)'
export const db = getFirestore(app, 'mindmap-tab');

export default app;
