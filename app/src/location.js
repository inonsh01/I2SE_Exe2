import { settings } from "./settings.js";

/** The device location, or null if the user refuses, it times out, or it is not available. */
export function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: settings.locationTimeoutMs, maximumAge: 0 },
    );
  });
}
