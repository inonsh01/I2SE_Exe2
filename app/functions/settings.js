// Server-side settings. Everything adjustable lives here (requirement CFG).
export const SETTINGS = {
  region: "europe-west1",      // must match src/settings.js in the web app
  maxInstances: 5,             // cost protection: limits parallel function instances
  codePeriodSec: 15,           // how often the 6-digit code changes
  graceSlices: 1,              // previous code also accepted (typing delay)
  maxDistanceM: 150,           // allowed distance from the lecturer's location
  pingIntervalMin: 20,         // maniac mode: a check-in every 20 minutes
  devPingIntervalMin: 1,       // developer mode: a check-in every minute, to test and demo
  pingWindowSec: 60,           // time a student has to answer a check-in
  pingGraceMs: 3000,           // extra time for an answer that is slow on the network
  maxWrongAttempts: 5,         // per student per session, stops guessing
};
