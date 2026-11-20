import { logOut } from "./auth.js";

export const root = document.getElementById("app");
export const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Everything that listens to the database registers a stop function here.
// Changing screen stops them all, so nothing keeps running in the background.
export const watchers = [];
export const stopWatching = () => {
  while (watchers.length) watchers.pop()();
  document.getElementById("prompt")?.remove();
  document.getElementById("pingprompt")?.remove();
  document.getElementById("qrfull")?.remove();
};

const NAV = {
  lecturer: [["courses", "Courses"], ["settings", "Settings"], ["switch", "Switch role"]],
  student: [["home", "Home"], ["switch", "Switch role"]],
};
let navHandler = () => {};
export const setNavHandler = (fn) => { navHandler = fn; };

export function page(content, user, role, active) {
  const items = NAV[role] ?? [];
  const bar = user ? `
    <header class="topbar">
      <span class="brand">🎓 Classroom Tool</span>
      <nav class="nav" id="nav">
        ${items.map(([id, label]) => `<button data-nav="${id}" class="${id === active ? "active" : ""}">${label}</button>`).join("")}
        <span class="spacer"></span>
        ${role ? `<span class="badge">${role === "lecturer" ? "Lecturer" : "Student"}</span>` : ""}
        <button data-nav="logout">Sign out</button>
      </nav>
      ${user.photoURL ? `<img class="avatar" src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer">` : ""}
      <button class="burger" id="burger" aria-label="Menu">☰</button>
    </header>` : "";
  root.innerHTML = `${bar}<main>${content}</main>`;
  document.getElementById("burger")?.addEventListener("click", () => document.getElementById("nav").classList.toggle("open"));
  document.getElementById("nav")?.addEventListener("click", (e) => {
    const id = e.target.closest("[data-nav]")?.dataset.nav;
    if (!id) return;
    document.getElementById("nav").classList.remove("open");
    id === "logout" ? logOut() : navHandler(id);
  });
}

export function showError(e) {
  page(`<div class="center"><h1>Something went wrong</h1><p class="error">${esc(e.message)}</p>
    <button class="primary" onclick="location.reload()">Try again</button></div>`);
}

export const timeOf = (ts) => ts?.toDate ? ts.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "now";

export const STATUS = {
  VERIFIED: ["Verified", "ok"], UNVERIFIED_LOCATION: ["Unverified location", "warn"],
  REJECTED: ["Rejected", "bad"], NOT_CONFIRMED: ["Not confirmed", "muted"],
};
export const badge = (st) => `<span class="pill ${STATUS[st]?.[1] ?? "muted"}">${STATUS[st]?.[0] ?? st}</span>`;
