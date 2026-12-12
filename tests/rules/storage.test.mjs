// Cloud Storage security rules tests. Run with: npm run test:rules
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

const PROJECT_ID = "demo-beyond-the-pain";
const UUID = "0b9f7c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b";

let env;
const bytes = (n) => new Uint8Array(n);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
    storage: { rules: readFileSync("storage.rules", "utf8") },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearStorage();
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "admins/admin1"), { note: "test admin" });
    await uploadBytes(ref(ctx.storage(), `stories/s1/${UUID}.jpg`), bytes(10), { contentType: "image/jpeg" });
  });
});

const anonStorage = () => env.unauthenticatedContext().storage();

describe("uploads", () => {
  it("accepts an image with a random file name", async () => {
    await assertSucceeds(
      uploadBytes(ref(anonStorage(), `stories/new/${crypto.randomUUID()}.jpg`), bytes(1000), { contentType: "image/jpeg" })
    );
  });
  it("accepts a video with a random file name", async () => {
    await assertSucceeds(
      uploadBytes(ref(anonStorage(), `resources/new/${crypto.randomUUID()}.mp4`), bytes(1000), { contentType: "video/mp4" })
    );
  });
  it("rejects original (identifying) file names", async () => {
    await assertFails(
      uploadBytes(ref(anonStorage(), "stories/new/IMG_Jane_Smith.jpg"), bytes(10), { contentType: "image/jpeg" })
    );
  });
  it("rejects disallowed file types", async () => {
    await assertFails(
      uploadBytes(ref(anonStorage(), `stories/new/${crypto.randomUUID()}.jpg`), bytes(10), { contentType: "text/html" })
    );
  });
  it("rejects images over 5MB", async () => {
    await assertFails(
      uploadBytes(ref(anonStorage(), `stories/new/${crypto.randomUUID()}.jpg`), bytes(5 * 1024 * 1024 + 1), { contentType: "image/jpeg" })
    );
  });
  it("rejects uploads outside the stories and resources folders", async () => {
    await assertFails(
      uploadBytes(ref(anonStorage(), `other/new/${crypto.randomUUID()}.jpg`), bytes(10), { contentType: "image/jpeg" })
    );
  });
  it("rejects overwriting an existing file", async () => {
    await assertFails(uploadBytes(ref(anonStorage(), `stories/s1/${UUID}.jpg`), bytes(10), { contentType: "image/jpeg" }));
  });
});

describe("reads and deletes", () => {
  it("lets anyone read story media", async () => {
    await assertSucceeds(getBytes(ref(anonStorage(), `stories/s1/${UUID}.jpg`)));
  });
  it("blocks the public from deleting files", async () => {
    await assertFails(deleteObject(ref(anonStorage(), `stories/s1/${UUID}.jpg`)));
    await assertFails(deleteObject(ref(env.authenticatedContext("someone").storage(), `stories/s1/${UUID}.jpg`)));
  });
  it("lets an admin delete files", async () => {
    await assertSucceeds(deleteObject(ref(env.authenticatedContext("admin1").storage(), `stories/s1/${UUID}.jpg`)));
  });
});
