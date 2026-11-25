import { settings } from "./settings.js";

/** The device location, or null if the user refuses, it times out, or it is not available. */
let warm = null;   // { at, promise }: a reading that was started early, so the tap does not wait for the GPS

function read() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: settings.locationTimeoutMs, maximumAge: 0 },
    );
  });
}

/** Starts reading the location now. A tap within `settings.locationReuseMs` uses this reading instead of waiting again. */
export function warmUpLocation() { warm = { at: Date.now(), promise: read() }; }

export function getLocation() {
  if (warm && Date.now() - warm.at < settings.locationReuseMs) { const p = warm.promise; warm = null; return p; }
  return read();
}
