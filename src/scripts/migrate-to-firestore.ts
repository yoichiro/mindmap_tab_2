import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';
import * as path from 'path';

// =============================================================================
// ▼▼▼ 設定項目 ▼▼▼
// =============================================================================

// 1. FirebaseプロジェクトのサービスアカウントキーのJSONファイルへのパス
// Firebaseコンソールの「プロジェクトの設定 > サービスアカウント」から新しい秘密鍵を生成し、
// このプロジェクトのルートなどに配置してください。（例: './serviceAccountKey.json'）
// ※このファイルはGitにコミットしないように、.gitignoreに追加することを強く推奨します！
const SERVICE_ACCOUNT_KEY_PATH = './mindmap-tab-firebase-adminsdk-fbsvc-da709ceb4b.json';

// 2. Firebase Realtime DatabaseのURL
// Firebaseコンソールの「Realtime Database」のページ上部に表示されています。
// （例: 'https://<your-project-id>-default-rtdb.firebaseio.com'）
const DATABASE_URL = 'https://mindmap-tab.firebaseio.com/';

// =============================================================================
// ▲▲▲ 設定項目 ▲▲▲
// =============================================================================

// Firebase Admin SDKの初期化
try {
  // require() はESLintエラーを引き起こすため、fsモジュールを使って同期的にファイルを読み込みます。
  const absolutePath = path.resolve(process.cwd(), SERVICE_ACCOUNT_KEY_PATH);
  const serviceAccountJson = fs.readFileSync(absolutePath, 'utf8');
  const serviceAccount = JSON.parse(serviceAccountJson);

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: DATABASE_URL,
  });
} catch (e) {
  console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
  console.error('Firebase Admin SDKの初期化に失敗しました。');
  console.error('SERVICE_ACCOUNT_KEY_PATH と DATABASE_URL を正しく設定してください。');
  if (e instanceof Error) {
    console.error('エラー詳細:', e.message);
  } else {
    console.error('予期せぬエラーです:', e);
  }
  console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
  process.exit(1);
}

const rtdb = admin.database();
// Firestoreのデータベース名を指定して接続します
const firestore = getFirestore('mindmap-tab');

/**
 * Realtime DatabaseからFirestoreへデータを移行するメインの関数
 */
async function migrateData() {
  console.log('🚀 データ移行を開始します...');

  // 1. Realtime DBから全ユーザーのプライベートマインドマップデータを取得
  const mindmapsRef = rtdb.ref('mindmaps/private');
  const snapshot = await mindmapsRef.once('value');
  const usersData = snapshot.val();

  if (!usersData) {
    console.log('✅ 移行対象のデータが見つかりませんでした。処理を終了します。');
    return;
  }

  console.log(`Found ${Object.keys(usersData).length}人のユーザーデータを移行します。`);

  // 2. ユーザーごとにループ処理
  for (const uid in usersData) {
    try {
      console.log(`[Processing] User: ${uid}`);
      const userMindmaps = usersData[uid];

      // 3. Firestoreに `users/<uid>` ドキュメントを作成（フィールドは空）
      const userDocRef = firestore.collection('users').doc(uid);
      await userDocRef.set({});

      // 4. `users/<uid>/mindmaps` サブコレクションにマインドマップを追加
      const mindmapsCollectionRef = userDocRef.collection('mindmaps');
      const mindmapIds = Object.keys(userMindmaps);

      console.log(`  - Found ${mindmapIds.length}個のマインドマップ...`);

      for (const docId in userMindmaps) {
        const mindmapData = userMindmaps[docId];
        
        // content, created, updated のみを持つ新しいオブジェクトを作成
        const newMindmapData = {
          content: mindmapData.content || '',
          created: mindmapData.created || Date.now(),
          updated: mindmapData.updated || Date.now(),
        };

        await mindmapsCollectionRef.add(newMindmapData);
      }
      console.log(`  - ✅  Successfully migrated ${mindmapIds.length}個のマインドマップ for user ${uid}`);

    } catch (e) {
      console.error(`  - ❌ Error migrating data for user ${uid}:`);
      if (e instanceof Error) {
        console.error(e.message);
      } else {
        console.error(e);
      }
    }
  }

  console.log('🎉🎉🎉 すべてのデータの移行が完了しました！お疲れ様でした！ 🎉🎉🎉');
}

// スクリプトの実行
migrateData().catch(e => {
  console.error('移行処理中に予期せぬエラーが発生しました:');
  if (e instanceof Error) {
    console.error(e.message);
  } else {
    console.error(e);
  }
});