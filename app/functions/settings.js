// Server-side settings. Everything adjustable lives here (requirement CFG).
export const SETTINGS = {
  region: "europe-west1",      // must match src/settings.js in the web app
  maxInstances: 5,             // cost protection: limits parallel function instances
  codePeriodSec: 15,           // how often the 6-digit code changes
  graceSlices: 1,              // previous code also accepted (typing delay)
  maxWrongAttempts: 5,         // per student per session, stops guessing
};
