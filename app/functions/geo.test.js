import { test } from "node:test";
import assert from "node:assert/strict";
import { distanceM, decideStatus, cleanPoint } from "./geo.js";

const A = { lat: 32.1000, lng: 35.1800 };

test("distance of a point to itself is 0", () => assert.equal(Math.round(distanceM(A, A)), 0));

test("0.001 degrees of latitude is about 111 m", () => {
  const d = distanceM(A, { lat: A.lat + 0.001, lng: A.lng });
  assert.ok(d > 105 && d < 117, String(d));
});

test("inside the limit is VERIFIED", () =>
  assert.equal(decideStatus({ lat: A.lat + 0.0005, lng: A.lng }, A, 150).status, "VERIFIED"));

test("outside the limit is REJECTED with distance and note", () => {
  const r = decideStatus({ lat: A.lat + 0.01, lng: A.lng }, A, 150);
  assert.equal(r.status, "REJECTED");
  assert.ok(r.distanceM > 1000 && r.note.includes("outside"));
});

test("the limit is configurable", () =>
  assert.equal(decideStatus({ lat: A.lat + 0.0005, lng: A.lng }, A, 20).status, "REJECTED"));

test("missing student location is UNVERIFIED_LOCATION with a note", () => {
  for (const s of [null, undefined, {}, { lat: "x", lng: 1 }, { lat: 200, lng: 0 }]) {
    const r = decideStatus(s, A, 150);
    assert.equal(r.status, "UNVERIFIED_LOCATION");
    assert.ok(r.note.includes("not shared"));
  }
});

test("missing lecturer location is UNVERIFIED_LOCATION", () =>
  assert.equal(decideStatus(A, null, 150).status, "UNVERIFIED_LOCATION"));

test("cleanPoint keeps valid points and drops invalid ones", () => {
  assert.deepEqual(cleanPoint({ lat: 1, lng: 2, accuracy: 12.6 }), { lat: 1, lng: 2, accuracy: 13 });
  assert.equal(cleanPoint({ lat: NaN, lng: 2 }), null);
});
