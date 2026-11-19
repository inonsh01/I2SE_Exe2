import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, googleProvider } from "./firebase.js";

export const signIn = () => signInWithPopup(auth, googleProvider);
export const logOut = () => signOut(auth);
export const onUser = (cb) => onAuthStateChanged(auth, cb);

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
