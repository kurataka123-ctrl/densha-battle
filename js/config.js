// Firebase の せってい（2026-12-09 Firebase コンソールで 作成）。
// この値は ページに 入るので だれでも 見られるが、ひみつの 鍵ではない。
// データの 安全は database.rules.json（セキュリティルール）で まもる。
export const firebaseConfig = {
  apiKey: 'AIzaSyBJ0soY7L5AwKJVoC86OfriTYcn-Wg70NY',
  authDomain: 'densha-battle.firebaseapp.com',
  databaseURL: 'https://densha-battle-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'densha-battle',
  storageBucket: 'densha-battle.firebasestorage.app',
  messagingSenderId: '717760577819',
  appId: '1:717760577819:web:180944786f9da087a5d3be',
};

// Firebase の プログラム（SDK）の 置き場所と バージョン
export const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';

// このゲームの バージョン（画面の いちばん下に 出る）
export const APP_VERSION = '1.0.0';
