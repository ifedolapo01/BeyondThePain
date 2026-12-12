// Firestore security rules tests. Run with: npm run test:rules
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, it } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

const PROJECT_ID = "demo-beyond-the-pain";
const UUID = "0b9f7c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b";
const BLOB = "https://abc123.public.blob.vercel-storage.com";
const STORY_ID = "AbCdEfGhIjKlMnOpQrSt";
const blobUrl = (kind, id, ext = "jpg") => `${BLOB}/${kind}/${id}/${UUID}.${ext}`;

let env;

const anon = () => env.unauthenticatedContext().firestore();
const user = () => env.authenticatedContext("someone").firestore();
const admin = () => env.authenticatedContext("admin1").firestore();

const validStory = (overrides = {}) => ({
  title: "My story",
  contributorType: "parent",
  topic: "hospital-experiences",
  summary: "A short description",
  snippet: "Short",
  story: "The full story",
  authorName: "Anonymous",
  authorAge: "18-24",
  mediaUrls: null,
  videoUrl: null,
  status: "pending",
  consentGiven: true,
  createdAt: serverTimestamp(),
  ...overrides,
});

const validResource = (overrides = {}) => ({
  title: "Tip",
  category: "General",
  sentiment: null,
  content: "Details",
  authorName: "Anonymous",
  mediaUrls: null,
  videoUrl: null,
  status: "pending",
  consentGiven: true,
  createdAt: serverTimestamp(),
  ...overrides,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "admins/admin1"), { note: "test admin" });
    await setDoc(doc(db, "topics/hospital-experiences"), { name: "Hospital Experiences", description: "", order: 1, active: true });
    await setDoc(doc(db, "topics/retired-topic"), { name: "Old", description: "", order: 2, active: false });
    await setDoc(doc(db, "stories/published"), { title: "P", status: "published", createdAt: new Date(), empathyCount: 2 });
    await setDoc(doc(db, "stories/legacy"), { title: "L", createdAt: new Date() });
    await setDoc(doc(db, "stories/pending"), { title: "Q", status: "pending", createdAt: new Date() });
    await setDoc(doc(db, "stories/archived"), { title: "A", status: "archived", moderationReason: "x", createdAt: new Date() });
    await setDoc(doc(db, "stories/rejected"), { title: "R", status: "rejected", createdAt: new Date() });
    await setDoc(doc(db, "stories/published/comments/c1"), { content: "hi", status: "published", createdAt: new Date() });
    await setDoc(doc(db, "stories/published/comments/c2"), { content: "bad", status: "archived", createdAt: new Date() });
    await setDoc(doc(db, "resources/r1"), { title: "R", status: "published", createdAt: new Date() });
    await setDoc(doc(db, "resources/r2"), { title: "R2", status: "pending", createdAt: new Date() });
  });
});

describe("public reads", () => {
  it("can read a published story", async () => {
    await assertSucceeds(getDoc(doc(anon(), "stories/published")));
  });
  it("can read a legacy story with no status by direct link", async () => {
    await assertSucceeds(getDoc(doc(anon(), "stories/legacy")));
  });
  for (const id of ["pending", "archived", "rejected"]) {
    it(`cannot read a ${id} story`, async () => {
      await assertFails(getDoc(doc(anon(), `stories/${id}`)));
    });
  }
  it("can list stories filtered to published", async () => {
    await assertSucceeds(
      getDocs(query(collection(anon(), "stories"), where("status", "==", "published"), orderBy("createdAt", "desc")))
    );
  });
  it("cannot list stories without the published filter", async () => {
    await assertFails(getDocs(query(collection(anon(), "stories"), orderBy("createdAt", "desc"))));
  });
  it("can list published comments, not archived ones", async () => {
    const comments = collection(anon(), "stories/published/comments");
    await assertSucceeds(getDocs(query(comments, where("status", "==", "published"), orderBy("createdAt", "desc"))));
    await assertFails(getDoc(doc(anon(), "stories/published/comments/c2")));
    await assertFails(getDocs(comments));
  });
  it("can list published resources but not pending ones", async () => {
    await assertSucceeds(getDocs(query(collection(anon(), "resources"), where("status", "==", "published"))));
    await assertFails(getDoc(doc(anon(), "resources/r2")));
    await assertFails(getDocs(collection(anon(), "resources")));
  });
  it("cannot read admins or the moderation log", async () => {
    await assertFails(getDoc(doc(anon(), "admins/admin1")));
    await assertFails(getDocs(collection(user(), "moderationLog")));
  });
});

describe("story submissions", () => {
  it("accepts a valid pending story", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "stories")), validStory()));
  });
  it("accepts a story with media in its own Blob folder", async () => {
    await assertSucceeds(
      setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({
        mediaUrls: [blobUrl("stories", STORY_ID), blobUrl("stories", STORY_ID)],
        videoUrl: blobUrl("stories", STORY_ID, "mp4"),
      }))
    );
  });
  it("rejects media from another submission's folder", async () => {
    await assertFails(
      setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({ mediaUrls: [blobUrl("stories", "SomeOtherDocId123456")] }))
    );
    await assertFails(
      setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({ mediaUrls: [blobUrl("resources", STORY_ID)] }))
    );
  });
  it("rejects a video in the image list and an image as the video", async () => {
    await assertFails(setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({ mediaUrls: [blobUrl("stories", STORY_ID, "mp4")] })));
    await assertFails(setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({ videoUrl: blobUrl("stories", STORY_ID, "jpg") })));
  });
  it("accepts a story without a topic", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "stories")), validStory({ topic: null })));
    const withoutOptional = validStory();
    delete withoutOptional.topic;
    delete withoutOptional.summary;
    await assertSucceeds(setDoc(doc(collection(anon(), "stories")), withoutOptional));
  });
  it("rejects unknown or inactive topics", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ topic: "made-up-topic" })));
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ topic: "retired-topic" })));
  });
  it("rejects an unknown contributor type or the legacy category field", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ contributorType: "admin" })));
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ category: "Patient" })));
  });
  it("rejects an overlong summary", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ summary: "x".repeat(301) })));
  });
  it("rejects a story that tries to publish itself", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ status: "published" })));
  });
  it("rejects a story without consent", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ consentGiven: false })));
  });
  it("rejects unexpected fields", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ featured: true })));
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ empathyCount: 500 })));
  });
  it("rejects a client-chosen timestamp", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ createdAt: new Date(0) })));
  });
  it("rejects media hosted elsewhere", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ mediaUrls: ["https://evil.example/x.png"] })));
    await assertFails(
      setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({ mediaUrls: [`https://evil.example/stories/${STORY_ID}/${UUID}.jpg`] }))
    );
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ videoUrl: "https://evil.example/x.mp4" })));
  });
  it("rejects more than 4 images", async () => {
    await assertFails(
      setDoc(doc(anon(), `stories/${STORY_ID}`), validStory({ mediaUrls: Array(5).fill(blobUrl("stories", STORY_ID)) }))
    );
  });
  it("rejects an empty or oversized title", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ title: "" })));
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ title: "x".repeat(201) })));
  });
  it("rejects overwriting an existing story", async () => {
    await assertFails(setDoc(doc(anon(), "stories/published"), validStory()));
  });
});

describe("reactions", () => {
  it("allows adding one reaction to a published story", async () => {
    await assertSucceeds(updateDoc(doc(anon(), "stories/published"), { empathyCount: increment(1) }));
    await assertSucceeds(updateDoc(doc(anon(), "stories/published"), { strengthCount: increment(1) }));
  });
  it("allows reacting to a legacy story", async () => {
    await assertSucceeds(updateDoc(doc(anon(), "stories/legacy"), { empathyCount: increment(1) }));
  });
  it("blocks adding more than one at a time", async () => {
    await assertFails(updateDoc(doc(anon(), "stories/published"), { empathyCount: increment(5) }));
    await assertFails(updateDoc(doc(anon(), "stories/published"), { empathyCount: increment(1), strengthCount: increment(1) }));
  });
  it("blocks lowering or resetting counts", async () => {
    await assertFails(updateDoc(doc(anon(), "stories/published"), { empathyCount: 0 }));
  });
  it("blocks editing story content", async () => {
    await assertFails(updateDoc(doc(anon(), "stories/published"), { title: "defaced" }));
    await assertFails(updateDoc(doc(user(), "stories/published"), { status: "archived" }));
  });
  it("blocks reacting to a pending story", async () => {
    await assertFails(updateDoc(doc(anon(), "stories/pending"), { empathyCount: increment(1) }));
  });
});

describe("comments", () => {
  const comment = (o = {}) => ({ authorName: "Anon", content: "Sending love", status: "published", createdAt: serverTimestamp(), ...o });
  it("allows commenting on a published story", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "stories/published/comments")), comment()));
  });
  it("blocks commenting on a pending story", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories/pending/comments")), comment()));
  });
  it("blocks invalid comments", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories/published/comments")), comment({ status: "archived" })));
    await assertFails(setDoc(doc(collection(anon(), "stories/published/comments")), comment({ content: "" })));
    await assertFails(setDoc(doc(collection(anon(), "stories/published/comments")), comment({ content: "x".repeat(2001) })));
  });
  it("blocks the public from archiving comments", async () => {
    await assertFails(updateDoc(doc(anon(), "stories/published/comments/c1"), { status: "archived" }));
  });
});

describe("resource submissions", () => {
  it("accepts a valid pending resource", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "resources")), validResource()));
  });
  it("accepts a resource with an image in its own Blob folder", async () => {
    await assertSucceeds(
      setDoc(doc(anon(), `resources/${STORY_ID}`), validResource({ mediaUrls: [blobUrl("resources", STORY_ID)] }))
    );
  });
  it("accepts a positive hospital recommendation", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "resources")), validResource({ category: "Hospital", sentiment: "Recommended" })));
  });
  it("rejects a negative provider review", async () => {
    await assertFails(setDoc(doc(collection(anon(), "resources")), validResource({ category: "Hospital", sentiment: "Wary" })));
  });
  it("rejects a resource that tries to publish itself", async () => {
    await assertFails(setDoc(doc(collection(anon(), "resources")), validResource({ status: "published" })));
  });
  it("blocks the public from editing resources", async () => {
    await assertFails(updateDoc(doc(anon(), "resources/r1"), { title: "changed" }));
  });
});

describe("topics", () => {
  const topic = { name: "New topic", description: "d", order: 3, active: true };
  it("anyone can read topics", async () => {
    await assertSucceeds(getDocs(collection(anon(), "topics")));
  });
  it("only admins can create or change topics", async () => {
    await assertFails(setDoc(doc(anon(), "topics/new-topic"), topic));
    await assertFails(setDoc(doc(user(), "topics/new-topic"), topic));
    await assertSucceeds(setDoc(doc(admin(), "topics/new-topic"), topic));
    await assertSucceeds(updateDoc(doc(admin(), "topics/new-topic"), { active: false }));
  });
  it("rejects malformed topics", async () => {
    await assertFails(setDoc(doc(admin(), "topics/Bad ID"), topic));
    await assertFails(setDoc(doc(admin(), "topics/ok-id"), { ...topic, order: "1" }));
    await assertFails(setDoc(doc(admin(), "topics/ok-id"), { ...topic, extra: true }));
  });
});

describe("related stories", () => {
  it("public can query published stories by topic or contributor type", async () => {
    await assertSucceeds(getDocs(query(collection(anon(), "stories"), where("status", "==", "published"), where("topic", "==", "x"))));
    await assertSucceeds(getDocs(query(collection(anon(), "stories"), where("status", "==", "published"), where("category", "==", "Patient"))));
    await assertFails(getDocs(query(collection(anon(), "stories"), where("topic", "==", "x"))));
  });
});

describe("admins", () => {
  it("a signed-in non-admin gets no admin powers", async () => {
    await assertFails(getDoc(doc(user(), "stories/pending")));
    await assertFails(updateDoc(doc(user(), "stories/pending"), { status: "published" }));
    await assertFails(setDoc(doc(user(), "admins/someone"), { self: true }));
    await assertFails(getDocs(collectionGroup(user(), "comments")));
  });
  it("an admin can check their own admin record, but not edit it", async () => {
    await assertSucceeds(getDoc(doc(admin(), "admins/admin1")));
    await assertFails(setDoc(doc(admin(), "admins/admin1"), { changed: true }));
  });
  it("an admin can read and approve pending content with a log entry", async () => {
    const db = admin();
    await assertSucceeds(getDoc(doc(db, "stories/pending")));
    const batch = writeBatch(db);
    batch.update(doc(db, "stories/pending"), { status: "published", publishedAt: serverTimestamp() });
    batch.set(doc(collection(db, "moderationLog")), {
      action: "approve",
      targetPath: "stories/pending",
      reason: null,
      adminUid: "admin1",
      at: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());
  });
  it("an admin can list everything, including archived comments across stories", async () => {
    await assertSucceeds(getDocs(query(collection(admin(), "stories"), orderBy("createdAt", "desc"))));
    await assertSucceeds(getDocs(query(collectionGroup(admin(), "comments"), where("status", "==", "archived"))));
    await assertSucceeds(getDocs(collectionGroup(admin(), "comments")));
  });
  it("moderation log entries can't be forged, edited or deleted", async () => {
    const db = admin();
    const entry = { action: "archive", targetPath: "stories/x", reason: "r", adminUid: "someone-else", at: serverTimestamp() };
    await assertFails(setDoc(doc(db, "moderationLog/forged"), entry));
    await assertSucceeds(setDoc(doc(db, "moderationLog/real"), { ...entry, adminUid: "admin1" }));
    await assertFails(updateDoc(doc(db, "moderationLog/real"), { reason: "changed" }));
  });
});
