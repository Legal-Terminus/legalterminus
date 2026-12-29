/**
 * #476: does this browser hold a Firebase sign-in? Answered WITHOUT loading
 * Firebase, so the public pages (where nearly every visitor is signed out) do
 * not download the Firebase SDK just to learn that.
 *
 * Firebase Auth keeps the signed-in user in IndexedDB (database
 * "firebaseLocalStorageDb", store "firebaseLocalStorage", key
 * "firebase:authUser:<apiKey>:<app>"), or in localStorage where IndexedDB is
 * unavailable. Resolves true when such a key exists, and also when this cannot
 * be told (the caller then loads Firebase as before). Never creates the
 * database: if it does not exist yet, the open is cancelled.
 */
const DB = "firebaseLocalStorageDb";
const STORE = "firebaseLocalStorage";
const PREFIX = "firebase:authUser:";

export function hasStoredSignIn() {
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      if (window.localStorage.key(i)?.startsWith(PREFIX)) return Promise.resolve(true);
    }
  } catch { /* storage blocked: fall through to IndexedDB */ }

  return new Promise((resolve) => {
    let req;
    let missing = false;
    try {
      req = window.indexedDB.open(DB);
    } catch {
      resolve(true);
      return;
    }
    // No such database: nobody has signed in here. Abort so it is not created.
    req.onupgradeneeded = () => {
      missing = true;
      req.transaction.abort();
    };
    req.onerror = () => resolve(!missing);
    req.onblocked = () => resolve(true);
    req.onsuccess = () => {
      const db = req.result;
      try {
        if (!db.objectStoreNames.contains(STORE)) {
          db.close();
          resolve(false);
          return;
        }
        const keys = db.transaction(STORE, "readonly").objectStore(STORE).getAllKeys();
        keys.onsuccess = () => {
          db.close();
          resolve(keys.result.some((k) => String(k).startsWith(PREFIX)));
        };
        keys.onerror = () => {
          db.close();
          resolve(true);
        };
      } catch {
        db.close();
        resolve(true);
      }
    };
  });
}
