// Pure location logic: distance and the attendance status decision.

const validPoint = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
  && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

/** Clean a location sent by a browser, or null if it is missing or invalid. */
export const cleanPoint = (p) => validPoint(p)
  ? { lat: p.lat, lng: p.lng, accuracy: Number.isFinite(p.accuracy) ? Math.round(p.accuracy) : null }
  : null;

/** Distance in meters between two points (haversine formula). */
export function distanceM(a, b) {
  const R = 6371000, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Status after a correct code. Never throws; missing data gives UNVERIFIED_LOCATION. */
export function decideStatus(student, lecturer, maxDistanceM) {
  if (!validPoint(student)) {
    return { status: "UNVERIFIED_LOCATION", distanceM: null, note: "location not shared, presence not fully confirmed" };
  }
  if (!validPoint(lecturer)) {
    return { status: "UNVERIFIED_LOCATION", distanceM: null, note: "lecturer location missing, presence not fully confirmed" };
  }
  const d = Math.round(distanceM(student, lecturer));
  return d <= maxDistanceM
    ? { status: "VERIFIED", distanceM: d, note: "" }
    : { status: "REJECTED", distanceM: d, note: `outside allowed distance (${d} m, limit ${maxDistanceM} m)` };
}
