import { initializeApp } from "firebase/app";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { firebaseConfig } from "./firebaseConfig.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
// Offline cache keeps the app usable on a flaky classroom network.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  // Falls back to long polling quickly when the network blocks the normal connection.
  experimentalAutoDetectLongPolling: true,
});

import { settings } from "./settings.js";
export const functions = getFunctions(app, settings.functionsRegion);

export const storage = getStorage(app);
