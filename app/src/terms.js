import { esc, page } from "./ui.js";

export const TERMS_VERSION = 1;    // raise it when the text changes, and everyone is asked again

/** The text is short on purpose, in plain words. */
const POINTS = [
  ["What we store", "Your name and Google e-mail, the courses you join, your attendance, and your votes and comments."],
  ["Votes", "A vote is stored with your account only so that you vote once. The lecturer never sees who voted for what."],
  ["Comments", "You can send a comment anonymously. An anonymous comment is stored without your name, and nobody can see who wrote it."],
  ["Location", "Attendance checks your phone's location to see that you are in the room. It is only compared with the lecturer's location, and you can refuse. Then your attendance is marked as unverified."],
  ["AI service", "Material that the lecturer uploads (recordings, lecture text, homework repositories) is sent to an external AI service (Google Gemini) to make summaries and reviews. Do not include anything that must stay private."],
];

/** Shows the terms. `onAccept` runs after the person agrees. Nobody continues without accepting. */
export function showTerms(user, onAccept, onDecline) {
  page(`<div class="center" style="max-width:36rem;margin:0 auto;text-align:left">
    <h1>Before you start</h1>
    <p class="sub">Please read this short notice and accept it to continue.</p>
    <div class="card">${POINTS.map(([t, x]) => `<p><strong>${esc(t)}.</strong> ${esc(x)}</p>`).join("")}</div>
    <p id="terr" class="error"></p>
    <div class="actions"><button id="accept" class="primary">I accept</button><button id="decline">Sign out</button></div></div>`, user);
  document.getElementById("accept").onclick = async () => {
    try { await onAccept(); } catch (e) { document.getElementById("terr").textContent = e.message; }
  };
  document.getElementById("decline").onclick = onDecline;
}
