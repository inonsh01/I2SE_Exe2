// Web app settings. The region must match functions/settings.js.
export const settings = {
  functionsRegion: "europe-west1",
  locationReuseMs: 30000,     // a location read early (when a dialog or prompt opens) is used for this long
  locationTimeoutMs: 10000,   // how long to wait for the phone's location
};
