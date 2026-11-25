import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase.js";

// Same defaults and limits as functions/prefs.js. The server checks the values again.
export const PREF_DEFAULTS = { requireCode: true, codePeriodSec: 15, maxDistanceM: 150, attendanceWindowSec: 60, pingMode: false, devMode: false };
export const PREF_LIMITS = { codePeriodSec: [5, 60], maxDistanceM: [20, 1000], attendanceWindowSec: [10, 600] };

export async function getPrefs(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return { ...PREF_DEFAULTS, ...(snap.exists() ? snap.data().settings : {}) };
}

export const savePrefs = (uid, prefs) => setDoc(doc(db, "users", uid), { settings: prefs }, { merge: true });
