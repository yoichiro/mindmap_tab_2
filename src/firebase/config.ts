// Firebase configuration
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getFirestore } from 'firebase/firestore';

// Firebase config object - これらの値は実際のFirebaseプロジェクトの設定に置き換える必要があります
const firebaseConfig = {
  apiKey: 'AIzaSyAbjsDMgjpBwLS08BADaLletx2gr1z80-k',
  authDomain: 'mindmap-tab.firebaseapp.com',
  databaseURL: 'https://mindmap-tab.firebaseio.com',
  projectId: 'mindmap-tab',
  storageBucket: 'mindmap-tab.firebasestorage.app',
  messagingSenderId: '478811444852',
  appId: '1:478811444852:web:c0e49c0a020aa500a5a321',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Authentication and get a reference to the service
export const auth = getAuth(app);

// Initialize Realtime Database and get a reference to the service
export const database = getDatabase(app);

// Initialize Firestore and get a reference to the service
// 'mindmap-tab' データベースに接続します
export const db = getFirestore(app, 'mindmap-tab');

export default app;