/** A message a person can act on, from a Firebase or network error. The server's own text is used when it is specific. */
export function friendlyError(e) {
  const code = String(e?.code ?? "").replace("functions/", "").replace("firestore/", "");
  const text = String(e?.message ?? "");
  const generic = !text || text === code || /^(internal|unavailable|unknown)$/i.test(text) || /^[a-z-]+$/.test(text);
  switch (code) {
    case "unauthenticated": return "Your sign-in has expired. Sign in again.";
    case "permission-denied": return "You do not have permission to do this.";
    case "not-found": return generic ? "The server function was not found. The server may not be updated yet; ask the developer to deploy, then try again." : text;
    case "unavailable": case "deadline-exceeded": return "The server did not answer in time. Check the connection and try again.";
    case "resource-exhausted": return "Too many requests right now. Wait a minute and try again.";
    case "internal": case "unknown": return generic
      ? "The server could not finish. It may be restarting or not updated yet. Wait a minute and try again; if it keeps happening, tell the developer (technical detail below)."
      : text;
    default: return text || "Something went wrong. Try again.";
  }
}

