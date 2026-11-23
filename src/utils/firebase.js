// src/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
} from "firebase/auth";

// Cloud Functions 的網址集中在這裡，避免登入與推播各寫一份
const FUNCTIONS_BASE = "https://us-central1-line-schedule-liff.cloudfunctions.net";

const firebaseConfig = {
    apiKey: "AIzaSyD1-uxu9eHmt0JJSZeWOxZTHs_Dl9oUypQ",
    authDomain: "line-schedule-liff.firebaseapp.com",
    projectId: "line-schedule-liff",
    storageBucket: "line-schedule-liff.firebasestorage.app",
    messagingSenderId: "1034348545160",
    appId: "1:1034348545160:web:68fb371f1be3320a1d4b3d",
    measurementId: "G-XGTK80TCG7"
  };

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

// 用 LINE 登入的 ID token 向後端換 Firebase 身分，之後 Firestore 規則與推播 Function
// 才能靠 uid（= LINE userId）認人，不必再相信前端自己填的 userId。
// 模組層級只留一個進行中的 Promise：App 啟動、上傳封面、呼叫推播可能同時觸發，
// 共用同一次登入，避免匿名登入把剛換到的 LINE 身分蓋掉。
let _lineSignInPromise = null;
function signInFirebaseWithLine({ idToken, lineUserId }) {
  if (!_lineSignInPromise) {
    _lineSignInPromise = (async () => {
      // Firebase 會把上次的登入狀態存在瀏覽器，要等它讀完才知道現在是不是已登入
      await auth.authStateReady();
      if (auth.currentUser?.uid === lineUserId) return auth.currentUser;

      const res = await fetch(`${FUNCTIONS_BASE}/lineAuth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (!res.ok) throw new Error(`lineAuth HTTP ${res.status}`);
      const { customToken } = await res.json();
      const cred = await signInWithCustomToken(auth, customToken);
      return cred.user;
    })().catch((err) => {
      // 失敗要清掉，下次才有機會重試
      _lineSignInPromise = null;
      throw err;
    });
  }
  return _lineSignInPromise;
}

let _authReadyPromise = null;
async function ensureSignedIn() {
  // 若 LINE 登入換 token 正在進行，等它完成；失敗才退回匿名登入（僅供上傳封面這類不需身分的操作）
  if (_lineSignInPromise) {
    try {
      return await _lineSignInPromise;
    } catch {
      /* 改走匿名 */
    }
  }
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  if (_authReadyPromise) return (await _authReadyPromise).user;

  _authReadyPromise = signInAnonymously(auth);
  try {
    const cred = await _authReadyPromise;
    return cred.user;
  } finally {
    _authReadyPromise = null;
  }
}

export {
  db,
  storage,
  auth,
  ensureSignedIn,
  signInFirebaseWithLine,
  FUNCTIONS_BASE,
};
