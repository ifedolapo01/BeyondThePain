// Unit tests for the upload policy enforced by /api/upload. Run with: npm run test:unit
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, policyForPathname } from "../../src/lib/uploadPolicy.ts";

const ID = "AbCdEfGhIjKlMnOpQrSt";
const UUID = "0b9f7c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b";

describe("policyForPathname", () => {
  it("allows a cleaned JPEG in a story folder", () => {
    assert.deepEqual(policyForPathname(`stories/${ID}/${UUID}.jpg`), { contentType: "image/jpeg", maxBytes: MAX_IMAGE_BYTES });
  });
  it("allows MP4 and WebM videos in a resource folder", () => {
    assert.deepEqual(policyForPathname(`resources/${ID}/${UUID}.mp4`), { contentType: "video/mp4", maxBytes: MAX_VIDEO_BYTES });
    assert.deepEqual(policyForPathname(`resources/${ID}/${UUID}.webm`), { contentType: "video/webm", maxBytes: MAX_VIDEO_BYTES });
  });
  for (const bad of [
    `stories/${ID}/IMG_Jane_Smith.jpg`, // original file names
    `stories/${ID}/${UUID}.png`, // images must be the re-encoded JPEG
    `stories/${ID}/${UUID}.html`,
    `stories/${ID}/${UUID}.svg`,
    `other/${ID}/${UUID}.jpg`,
    `stories/short/${UUID}.jpg`,
    `stories/${ID}/../${UUID}.jpg`,
    `stories/${ID}/${UUID}.jpg/extra`,
    `/stories/${ID}/${UUID}.jpg`,
  ]) {
    it(`rejects ${bad}`, () => {
      assert.equal(policyForPathname(bad), null);
    });
  }
});
