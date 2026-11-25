import { ref, uploadBytesResumable } from "firebase/storage";
import { storage } from "./firebase.js";

export const MAX_MEDIA_MB = 200;     // the same limit as storage.rules and the server setting

/** Uploads a recording in resumable parts. `onProgress(percent)` is called while it goes. Returns { path, mimeType }. */
export function uploadRecording(file, courseId, uid, onProgress) {
  if (file.size > MAX_MEDIA_MB * 1024 * 1024) return Promise.reject(new Error(`The file is bigger than ${MAX_MEDIA_MB} MB.`));
  const mimeType = file.type || (/\.(mp4|mov|webm|mkv)$/i.test(file.name) ? "video/mp4" : "audio/mpeg");
  const path = `uploads/${courseId}/${uid}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_").slice(-60)}`;
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref(storage, path), file, { contentType: mimeType });
    task.on("state_changed", (s) => onProgress?.(Math.round((s.bytesTransferred / s.totalBytes) * 100)), reject, () => resolve({ path, mimeType }));
  });
}
