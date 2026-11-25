import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, googleProvider } from "./firebase.js";

export const signIn = () => signInWithPopup(auth, googleProvider);
export const logOut = () => signOut(auth);
export const onUser = (cb) => onAuthStateChanged(auth, cb);

/** The saved profile of the user (role, accepted terms), or null if there is none yet. */
export async function getProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

/** Stores that the user accepted the terms, with the date and the version of the text. */
export const saveTerms = (user, version) => setDoc(doc(db, "users", user.uid), {
  name: user.displayName ?? "", email: user.email ?? "", terms: { version, acceptedAt: serverTimestamp() },
}, { merge: true });

/** Returns the saved role ("lecturer" | "student") or null if not chosen yet. */
export async function getRole(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data().role : null;
}

export async function saveRole(user, role) {
  await setDoc(doc(db, "users", user.uid), {
    role,
    name: user.displayName ?? "",
    email: user.email ?? "",
    updatedAt: serverTimestamp(),
  }, { merge: true });
}
