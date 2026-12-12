// Unit tests for the server-rendered story page helpers. Run with: npm run test:unit
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { decodeFields, decodeValue, isSafeDocId } from "../../src/lib/firestore-decode.ts";
import { excerptText } from "../../src/lib/excerpt.ts";

describe("decodeValue", () => {
  it("decodes scalar Firestore REST values", () => {
    assert.equal(decodeValue({ stringValue: "hi" }), "hi");
    assert.equal(decodeValue({ integerValue: "42" }), 42);
    assert.equal(decodeValue({ doubleValue: 1.5 }), 1.5);
    assert.equal(decodeValue({ booleanValue: false }), false);
    assert.equal(decodeValue({ nullValue: null }), null);
  });
  it("decodes timestamps to Dates", () => {
    const d = decodeValue({ timestampValue: "2026-12-01T10:00:00Z" });
    assert.ok(d instanceof Date);
    assert.equal((d as Date).toISOString(), "2026-12-01T10:00:00.000Z");
  });
  it("decodes arrays and nested maps", () => {
    assert.deepEqual(
      decodeFields({
        mediaUrls: { arrayValue: { values: [{ stringValue: "a" }, { stringValue: "b" }] } },
        empty: { arrayValue: {} },
        reactionCounts: { mapValue: { fields: { relate: { integerValue: "3" }, love: { integerValue: "0" } } } },
      }),
      { mediaUrls: ["a", "b"], empty: [], reactionCounts: { relate: 3, love: 0 } }
    );
  });
});

describe("isSafeDocId", () => {
  it("accepts Firestore-style IDs", () => {
    assert.ok(isSafeDocId("AbCdEfGhIjKlMnOpQrSt"));
    assert.ok(isSafeDocId("pubHospitalParent0001"));
  });
  for (const bad of ["", "../admins/x", "a/b", "a?b", "a b", "%2F", "x".repeat(129)]) {
    it(`rejects ${JSON.stringify(bad.slice(0, 20))}`, () => assert.equal(isSafeDocId(bad), false));
  }
});

describe("excerptText", () => {
  it("leaves short text alone, collapsing whitespace", () => {
    assert.equal(excerptText("  Hello\n\nthere  "), "Hello there");
  });
  it("cuts long text on a word boundary within the limit", () => {
    const out = excerptText("word ".repeat(100), 50);
    assert.ok(out.length <= 50, out);
    assert.ok(out.endsWith("word…"), out);
  });
});

import { collectionSlug, isValidCollectionSlug, SUGGESTED_COLLECTIONS } from "../../src/lib/collections.ts";

describe("collectionSlug", () => {
  it("makes readable, rule-compatible IDs", () => {
    assert.equal(collectionSlug("What I Wish My Teachers Knew"), "what-i-wish-my-teachers-knew");
    assert.equal(collectionSlug("  Parents & Caregivers!  "), "parents-and-caregivers");
    assert.equal(collectionSlug("Café – Ünïcode"), "cafe-unicode");
  });
  it("never exceeds 60 characters or ends with a hyphen", () => {
    const s = collectionSlug("word ".repeat(30));
    assert.ok(s.length <= 60 && !s.endsWith("-") && isValidCollectionSlug(s), s);
  });
  it("every suggested collection has a valid slug", () => {
    for (const c of SUGGESTED_COLLECTIONS) assert.ok(isValidCollectionSlug(collectionSlug(c.title)), c.title);
  });
  it("rejects bad slugs", () => {
    for (const bad of ["", "Upper", "a--b", "-a", "a-", "a/b", "x".repeat(61)]) assert.equal(isValidCollectionSlug(bad), false, bad);
  });
});
