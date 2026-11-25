// Server-side settings. Everything adjustable lives here (requirement CFG).
export const SETTINGS = {
  region: "europe-west1",      // must match src/settings.js in the web app
  warmInstances: 0,            // functions kept ready (startLecture, openAttendance, getCode, confirmAttendance) so the first tap is not slow. Costs a few dollars a month each; set 0 to turn off
  maxInstances: 5,             // cost protection: limits parallel function instances
  codePeriodSec: 15,           // how often the 6-digit code changes
  graceSlices: 1,              // previous code also accepted (typing delay)
  maxDistanceM: 150,           // allowed distance from the lecturer's location
  pingIntervalMin: 20,         // maniac mode: a check-in every 20 minutes
  devPingIntervalMin: 1,       // developer mode: a check-in every minute, to test and demo
  pingWindowSec: 60,           // time a student has to answer a check-in
  pingGraceMs: 3000,           // extra time for an answer that is slow on the network
  aiModels: ["gemini-3.8-flash", "gemini-3.5-flash-lite"],   // tried in order; models change fast, so this is a setting
  aiDailyLimit: 150,           // most AI requests per day for the whole project (cost protection)
  aiTimeoutMs: 120000,         // wait for one AI answer
  maxMediaMB: 200,             // the biggest recording that can be uploaded or downloaded from a link
  reviewBudgetChars: 120000,   // how much of a repository is sent to the AI for one review
  reviewConcurrency: 3,        // reviews running at the same time
  reviewRunSeconds: 400,       // one run stops starting new reviews after this; the screen calls again for the rest
  reviewStaleMin: 10,          // a review stuck in "running" this long is put back in the queue
  maxReposPerBatch: 40,
  maxWrongAttempts: 5,         // per student per session, stops guessing
};
