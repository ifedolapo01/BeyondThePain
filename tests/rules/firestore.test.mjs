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
  deleteDoc,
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
const visitor = (uid = "visitor1") => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();

/** The batch the app sends to toggle a reaction. */
const react = (db, storyId, type, on, uid = "visitor1") => {
  const b = writeBatch(db);
  b.set(doc(db, `stories/${storyId}/reactions/${uid}`), { [type]: on }, { merge: true });
  b.update(doc(db, `stories/${storyId}`), { [`reactionCounts.${type}`]: increment(on ? 1 : -1), reactionTotal: increment(on ? 1 : -1) });
  return b.commit();
};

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

const validLibrary = (overrides = {}) => ({
  title: "Understanding sickle cell",
  description: "An introduction from a national organisation.",
  category: "understanding",
  audiences: ["warriors", "everyone"],
  type: "guide",
  nature: "education",
  source: "Example Society",
  url: "https://example.org/guide",
  publishedOn: "2025-03-01",
  lastReviewedOn: null,
  featured: false,
  status: "published",
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...overrides,
});

const validSuggestion = (overrides = {}) => ({
  title: "A helpful leaflet",
  url: "https://example.org/leaflet",
  source: "Example clinic",
  category: "schools",
  note: "Helped my child's teacher understand.",
  authorName: null,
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
    await setDoc(doc(db, "prompts/p1"), { text: "What helped you?", active: true, order: 1 });
    await setDoc(doc(db, "prompts/p2"), { text: "Retired prompt", active: false, order: 2 });
    await setDoc(doc(db, "stories/published"), { title: "P", status: "published", createdAt: new Date(), empathyCount: 2 });
    await setDoc(doc(db, "stories/legacy"), { title: "L", createdAt: new Date() });
    await setDoc(doc(db, "stories/pending"), { title: "Q", status: "pending", createdAt: new Date() });
    await setDoc(doc(db, "stories/archived"), { title: "A", status: "archived", moderationReason: "x", createdAt: new Date() });
    await setDoc(doc(db, "stories/rejected"), { title: "R", status: "rejected", createdAt: new Date() });
    await setDoc(doc(db, "stories/published/comments/c1"), { content: "hi", status: "published", createdAt: new Date() });
    await setDoc(doc(db, "stories/published/comments/c2"), { content: "bad", status: "archived", createdAt: new Date() });
    await setDoc(doc(db, "resources/r1"), { title: "R", status: "published", createdAt: new Date() });
    await setDoc(doc(db, "resources/r2"), { title: "R2", status: "pending", createdAt: new Date() });
    await setDoc(doc(db, "library/lib1"), { ...validLibrary(), createdAt: new Date(), updatedAt: new Date() });
    await setDoc(doc(db, "library/lib2"), { ...validLibrary({ status: "archived" }), createdAt: new Date(), updatedAt: new Date() });
    await setDoc(doc(db, "resourceSuggestions/s1"), { ...validSuggestion(), createdAt: new Date() });
    await setDoc(doc(db, "initiatives/pubEvent"), { kind: "event", title: "Community walk", summary: "A walk.", status: "published", featured: true, startDate: "2027-06-19", createdAt: new Date(), updatedAt: new Date() });
    await setDoc(doc(db, "initiatives/draftCampaign"), { kind: "campaign", title: "Draft", summary: "Not ready.", status: "draft", featured: false, createdAt: new Date(), updatedAt: new Date() });
    await setDoc(doc(db, "storyCollections/growing-up"), { title: "Growing Up", description: "", storyIds: ["published", "pending"], order: 1, status: "published", createdAt: new Date(), updatedAt: new Date() });
    await setDoc(doc(db, "storyCollections/draft-one"), { title: "Draft", description: "", storyIds: [], order: 2, status: "draft", createdAt: new Date(), updatedAt: new Date() });
    await setDoc(doc(db, "encouragement/n1"), { message: "You are not alone in this.", status: "published", consentGiven: true, createdAt: new Date() });
    await setDoc(doc(db, "encouragement/n2"), { message: "Waiting for review here.", status: "pending", consentGiven: true, createdAt: new Date() });
    await setDoc(doc(db, "encouragement/n3"), { message: "Removed note text here.", status: "archived", moderationReason: "x", consentGiven: true, createdAt: new Date() });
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
  it("a visitor can react once per type, and the counts update", async () => {
    await assertSucceeds(react(visitor(), "published", "relate", true));
    await assertSucceeds(react(visitor(), "published", "love", true));
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = (await getDoc(doc(ctx.firestore(), "stories/published"))).data();
      if (snap.reactionCounts.relate !== 1 || snap.reactionCounts.love !== 1 || snap.reactionTotal !== 2) {
        throw new Error(`unexpected counts: ${JSON.stringify(snap)}`);
      }
    });
  });
  it("blocks reacting twice with the same type", async () => {
    await assertSucceeds(react(visitor(), "published", "relate", true));
    await assertFails(react(visitor(), "published", "relate", true));
  });
  it("lets a visitor take a reaction back, once", async () => {
    await assertSucceeds(react(visitor(), "published", "helped", true));
    await assertSucceeds(react(visitor(), "published", "helped", false));
    await assertFails(react(visitor(), "published", "helped", false));
  });
  it("different visitors each count", async () => {
    await assertSucceeds(react(visitor("a"), "published", "thanks", true, "a"));
    await assertSucceeds(react(visitor("b"), "published", "thanks", true, "b"));
  });
  it("blocks bumping counters without the visitor's reaction record", async () => {
    await assertFails(updateDoc(doc(visitor(), "stories/published"), { "reactionCounts.relate": increment(1), reactionTotal: increment(1) }));
  });
  it("blocks bumping by more than one, or two types at once", async () => {
    const db = visitor();
    const b = writeBatch(db);
    b.set(doc(db, "stories/published/reactions/visitor1"), { relate: true }, { merge: true });
    b.update(doc(db, "stories/published"), { "reactionCounts.relate": increment(5), reactionTotal: increment(5) });
    await assertFails(b.commit());
    const b2 = writeBatch(db);
    b2.set(doc(db, "stories/published/reactions/visitor1"), { relate: true, love: true }, { merge: true });
    b2.update(doc(db, "stories/published"), { "reactionCounts.relate": increment(1), "reactionCounts.love": increment(1), reactionTotal: increment(2) });
    await assertFails(b2.commit());
  });
  it("blocks writing someone else's reaction record", async () => {
    await assertFails(react(visitor("mallory"), "published", "relate", true, "victim"));
  });
  it("blocks a reaction record written on its own (counts untouched)", async () => {
    await assertFails(setDoc(doc(visitor(), "stories/published/reactions/visitor1"), { relate: true }));
  });
  it("blocks deleting a reaction record to react again", async () => {
    await assertSucceeds(react(visitor(), "published", "relate", true));
    await assertFails(deleteDoc(doc(visitor(), "stories/published/reactions/visitor1")));
  });
  it("requires being signed in (anonymous is fine)", async () => {
    await assertFails(react(anon(), "published", "relate", true, "nobody"));
  });
  it("works on legacy stories, not on pending ones", async () => {
    await assertSucceeds(react(visitor(), "legacy", "relate", true));
    await assertFails(react(visitor(), "pending", "relate", true));
  });
  it("visitors can read only their own reaction record", async () => {
    await assertSucceeds(react(visitor(), "published", "relate", true));
    await assertSucceeds(getDoc(doc(visitor(), "stories/published/reactions/visitor1")));
    await assertFails(getDoc(doc(visitor("other"), "stories/published/reactions/visitor1")));
    await assertFails(getDocs(collection(visitor(), "stories/published/reactions")));
  });
  it("blocks the old Empathy/Strength counters and editing story content", async () => {
    await assertFails(updateDoc(doc(visitor(), "stories/published"), { empathyCount: increment(1) }));
    await assertFails(updateDoc(doc(anon(), "stories/published"), { title: "defaced" }));
    await assertFails(updateDoc(doc(visitor(), "stories/published"), { featured: true }));
  });
});

describe("bookmarks", () => {
  const bm = (o = {}) => ({ kind: "story", targetId: "published", title: "P", createdAt: serverTimestamp(), ...o });
  it("a visitor can save, list and remove their own bookmarks", async () => {
    const db = visitor();
    await assertSucceeds(setDoc(doc(db, "users/visitor1/bookmarks/story_published"), bm()));
    await assertSucceeds(getDocs(collection(db, "users/visitor1/bookmarks")));
    await assertSucceeds(deleteDoc(doc(db, "users/visitor1/bookmarks/story_published")));
  });
  it("nobody else can read or write them", async () => {
    await assertSucceeds(setDoc(doc(visitor(), "users/visitor1/bookmarks/story_published"), bm()));
    await assertFails(getDocs(collection(visitor("other"), "users/visitor1/bookmarks")));
    await assertFails(getDocs(collection(anon(), "users/visitor1/bookmarks")));
    await assertFails(setDoc(doc(visitor("other"), "users/visitor1/bookmarks/story_x"), bm({ targetId: "x" })));
  });
  it("rejects malformed bookmarks", async () => {
    await assertFails(setDoc(doc(visitor(), "users/visitor1/bookmarks/story_other"), bm()));
    await assertFails(setDoc(doc(visitor(), "users/visitor1/bookmarks/note_published"), bm({ kind: "note" })));
    await assertFails(setDoc(doc(visitor(), "users/visitor1/bookmarks/story_published"), bm({ extra: 1 })));
  });
});

describe("prompts and featured stories", () => {
  it("anyone can read prompts; only admins write them", async () => {
    await assertSucceeds(getDocs(collection(anon(), "prompts")));
    await assertFails(setDoc(doc(visitor(), "prompts/x"), { text: "A new prompt", active: true, order: 3 }));
    await assertSucceeds(setDoc(doc(admin(), "prompts/x"), { text: "A new prompt", active: true, order: 3 }));
    await assertFails(setDoc(doc(admin(), "prompts/y"), { text: "Hi", active: true, order: 3 }));
  });
  it("a story may answer an active prompt only", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "stories")), validStory({ promptId: "p1" })));
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ promptId: "p2" })));
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ promptId: "nope" })));
  });
  it("submissions can't mark themselves featured", async () => {
    await assertFails(setDoc(doc(collection(anon(), "stories")), validStory({ featured: true })));
  });
  it("the public can query featured published stories", async () => {
    await assertSucceeds(
      getDocs(query(collection(anon(), "stories"), where("status", "==", "published"), where("featured", "==", true), orderBy("featuredAt", "desc")))
    );
  });
  it("admins can feature a story and log it", async () => {
    const db = admin();
    const b = writeBatch(db);
    b.update(doc(db, "stories/published"), { featured: true, featuredAt: serverTimestamp() });
    b.set(doc(collection(db, "moderationLog")), { action: "feature", targetPath: "stories/published", reason: null, adminUid: "admin1", at: serverTimestamp() });
    await assertSucceeds(b.commit());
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

describe("resource library", () => {
  it("the public can read published entries and list them by status", async () => {
    await assertSucceeds(getDoc(doc(anon(), "library/lib1")));
    await assertSucceeds(getDocs(query(collection(anon(), "library"), where("status", "==", "published"))));
  });
  it("archived entries and unfiltered lists are hidden from the public", async () => {
    await assertFails(getDoc(doc(anon(), "library/lib2")));
    await assertFails(getDocs(collection(anon(), "library")));
  });
  it("admins can read everything", async () => {
    await assertSucceeds(getDocs(collection(admin(), "library")));
  });
  it("only admins can create entries", async () => {
    await assertSucceeds(setDoc(doc(collection(admin(), "library")), validLibrary()));
    await assertFails(setDoc(doc(collection(anon(), "library")), validLibrary()));
    await assertFails(setDoc(doc(collection(user(), "library")), validLibrary()));
    await assertFails(setDoc(doc(collection(visitor(), "library")), validLibrary()));
  });
  it("entries must name a source and use an https link", async () => {
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ source: "" })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ url: "http://example.org" })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ url: "javascript:alert(1)" })));
  });
  it("professional medical guidance needs a last-reviewed date", async () => {
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ nature: "clinical" })));
    await assertSucceeds(setDoc(doc(collection(admin(), "library")), validLibrary({ nature: "clinical", lastReviewedOn: "2026-11-30" })));
  });
  it("rejects unknown categories, audiences, types and malformed dates", async () => {
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ category: "Treatment" })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ audiences: [] })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ audiences: ["aliens"] })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ type: "podcast" })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ publishedOn: "March 2025" })));
    await assertFails(setDoc(doc(collection(admin(), "library")), validLibrary({ extra: true })));
  });
  it("admins can edit, feature and archive, but createdAt is fixed", async () => {
    await assertSucceeds(updateDoc(doc(admin(), "library/lib1"), { featured: true, featuredAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(admin(), "library/lib1"), { status: "archived", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(admin(), "library/lib1"), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(anon(), "library/lib1"), { title: "x", updatedAt: serverTimestamp() }));
  });
  it("visitors can bookmark library entries", async () => {
    await assertSucceeds(setDoc(doc(visitor(), "users/visitor1/bookmarks/library_lib1"), { kind: "library", targetId: "lib1", title: "U", createdAt: serverTimestamp() }));
  });
});

describe("resource suggestions", () => {
  it("anyone can suggest a resource for review", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "resourceSuggestions")), validSuggestion()));
    await assertSucceeds(setDoc(doc(collection(anon(), "resourceSuggestions")), validSuggestion({ url: null, source: null, category: null })));
  });
  it("suggestions can't publish themselves or skip consent", async () => {
    await assertFails(setDoc(doc(collection(anon(), "resourceSuggestions")), validSuggestion({ status: "accepted" })));
    await assertFails(setDoc(doc(collection(anon(), "resourceSuggestions")), validSuggestion({ consentGiven: false })));
    await assertFails(setDoc(doc(collection(anon(), "resourceSuggestions")), validSuggestion({ url: "ftp://x" })));
    await assertFails(setDoc(doc(collection(anon(), "resourceSuggestions")), validSuggestion({ note: "" })));
  });
  it("only admins can read suggestions", async () => {
    await assertFails(getDoc(doc(anon(), "resourceSuggestions/s1")));
    await assertFails(getDocs(collection(visitor(), "resourceSuggestions")));
    await assertSucceeds(getDocs(collection(admin(), "resourceSuggestions")));
  });
  it("admins can only change the review status", async () => {
    await assertSucceeds(updateDoc(doc(admin(), "resourceSuggestions/s1"), { status: "declined", reviewedAt: serverTimestamp(), reviewedBy: "admin1" }));
    await assertFails(updateDoc(doc(admin(), "resourceSuggestions/s1"), { note: "edited", status: "accepted", reviewedAt: serverTimestamp(), reviewedBy: "admin1" }));
    await assertFails(updateDoc(doc(anon(), "resourceSuggestions/s1"), { status: "accepted", reviewedAt: serverTimestamp(), reviewedBy: "x" }));
  });
});

describe("my submissions (private ownership)", () => {
  const NEW_ID = "NewStoryIdAbcdefghij";
  const submitStory = (db, uid = "visitor1", id = NEW_ID, overrides = {}) => {
    const b = writeBatch(db);
    b.set(doc(db, `stories/${id}`), validStory());
    b.set(doc(db, `stories/${id}/private/owner`), { uid, status: "pending", ...overrides.owner });
    b.set(doc(db, `users/${uid}/submissions/story_${id}`), { kind: "story", targetId: id, title: "My story", createdAt: serverTimestamp(), ...overrides.entry });
    return b.commit();
  };
  it("a visitor can submit a story with a private owner record and list entry", async () => {
    await assertSucceeds(submitStory(visitor()));
    await assertSucceeds(getDoc(doc(visitor(), `stories/${NEW_ID}/private/owner`)));
    await assertSucceeds(getDocs(collection(visitor(), "users/visitor1/submissions")));
  });
  it("the sender still can't read their unpublished story (moderator notes stay private)", async () => {
    await assertSucceeds(submitStory(visitor()));
    await assertFails(getDoc(doc(visitor(), `stories/${NEW_ID}`)));
  });
  it("others can't read the owner record or the list", async () => {
    await assertSucceeds(submitStory(visitor()));
    await assertFails(getDoc(doc(visitor("other"), `stories/${NEW_ID}/private/owner`)));
    await assertFails(getDoc(doc(anon(), `stories/${NEW_ID}/private/owner`)));
    await assertFails(getDocs(collection(visitor("other"), "users/visitor1/submissions")));
  });
  it("can't claim an existing story", async () => {
    await assertFails(setDoc(doc(visitor(), "stories/pending/private/owner"), { uid: "visitor1", status: "pending" }));
    await assertFails(setDoc(doc(visitor(), "stories/published/private/owner"), { uid: "visitor1", status: "pending" }));
  });
  it("can't create an owner record for someone else or with a status", async () => {
    await assertFails(submitStory(visitor(), "visitor1", NEW_ID, { owner: { uid: "other" } }));
    await assertFails(submitStory(visitor(), "visitor1", NEW_ID, { owner: { status: "published" } }));
  });
  it("list entries must point at a submission the visitor owns", async () => {
    await assertFails(setDoc(doc(visitor(), "users/visitor1/submissions/story_AbCdEfGhIjKlMnOpQrSt"), { kind: "story", targetId: "AbCdEfGhIjKlMnOpQrSt", title: "x", createdAt: serverTimestamp() }));
    await assertFails(submitStory(visitor(), "visitor1", NEW_ID, { entry: { kind: "tip" } }));
  });
  it("only admins update the status, and only the status", async () => {
    await assertSucceeds(submitStory(visitor()));
    await assertFails(updateDoc(doc(visitor(), `stories/${NEW_ID}/private/owner`), { status: "published" }));
    await assertSucceeds(updateDoc(doc(admin(), `stories/${NEW_ID}/private/owner`), { status: "published" }));
    await assertFails(updateDoc(doc(admin(), `stories/${NEW_ID}/private/owner`), { uid: "x" }));
    await assertFails(deleteDoc(doc(visitor(), `stories/${NEW_ID}/private/owner`)));
  });
  it("works for tips and suggestions", async () => {
    const db = visitor();
    const b = writeBatch(db);
    b.set(doc(db, "resources/TipIdAbcdefghijklmno"), validResource());
    b.set(doc(db, "resources/TipIdAbcdefghijklmno/private/owner"), { uid: "visitor1", status: "pending" });
    b.set(doc(db, "users/visitor1/submissions/tip_TipIdAbcdefghijklmno"), { kind: "tip", targetId: "TipIdAbcdefghijklmno", title: "Tip", createdAt: serverTimestamp() });
    await assertSucceeds(b.commit());
    const c = writeBatch(db);
    c.set(doc(db, "resourceSuggestions/SugIdAbcdefghijklmno"), validSuggestion());
    c.set(doc(db, "resourceSuggestions/SugIdAbcdefghijklmno/private/owner"), { uid: "visitor1", status: "pending" });
    c.set(doc(db, "users/visitor1/submissions/suggestion_SugIdAbcdefghijklmno"), { kind: "suggestion", targetId: "SugIdAbcdefghijklmno", title: "S", createdAt: serverTimestamp() });
    await assertSucceeds(c.commit());
    await assertSucceeds(updateDoc(doc(admin(), "resourceSuggestions/SugIdAbcdefghijklmno/private/owner"), { status: "accepted" }));
    await assertFails(updateDoc(doc(admin(), "resourceSuggestions/SugIdAbcdefghijklmno/private/owner"), { status: "published" }));
  });
});

describe("reports", () => {
  const report = (o = {}) => ({ targetPath: "stories/published", reason: "personal-info", details: "Has a full name", status: "open", createdAt: serverTimestamp(), ...o });
  it("anyone can report a published story or comment", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "reports")), report()));
    await assertSucceeds(setDoc(doc(collection(anon(), "reports")), report({ targetPath: "stories/published/comments/c1", details: null })));
  });
  it("can't report hidden content, invalid paths or reasons", async () => {
    await assertFails(setDoc(doc(collection(anon(), "reports")), report({ targetPath: "stories/pending" })));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report({ targetPath: "stories/published/comments/c2" })));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report({ targetPath: "stories/nope" })));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report({ targetPath: "admins/admin1" })));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report({ reason: "dislike" })));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report({ status: "resolved" })));
  });
  it("only admins read and resolve reports", async () => {
    const ref = doc(collection(anon(), "reports"));
    await assertSucceeds(setDoc(ref, report()));
    await assertFails(getDocs(collection(anon(), "reports")));
    await assertSucceeds(getDocs(collection(admin(), "reports")));
    await assertSucceeds(updateDoc(doc(admin(), ref.path), { status: "resolved", reviewedAt: serverTimestamp(), reviewedBy: "admin1" }));
    await assertFails(updateDoc(doc(admin(), ref.path), { details: "x" }));
  });
  it("admins can log edits and report decisions", async () => {
    for (const action of ["edit", "resolve", "dismiss"]) {
      await assertSucceeds(setDoc(doc(collection(admin(), "moderationLog")), { action, targetPath: "stories/published", reason: null, adminUid: "admin1", at: serverTimestamp() }));
    }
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

describe("encouragement wall", () => {
  const NOTE_ID = "NoteIdAbcdefghijklmn";
  const note = (o = {}) => ({ message: "Keep going. Hard days end.", authorName: "Ade", contributorType: "parent", status: "pending", consentGiven: true, createdAt: serverTimestamp(), ...o });
  const moderation = (o = {}) => ({ status: "published", moderationReason: null, moderatedAt: serverTimestamp(), moderatedBy: "admin1", ...o });

  it("anyone can send a pending note, with or without a name or perspective", async () => {
    await assertSucceeds(setDoc(doc(collection(anon(), "encouragement")), note()));
    await assertSucceeds(setDoc(doc(collection(anon(), "encouragement")), { message: "Thinking of you all.", status: "pending", consentGiven: true, createdAt: serverTimestamp() }));
  });
  it("rejects notes that skip review, consent, or the length and field limits", async () => {
    const db = anon();
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ status: "published" })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ consentGiven: false })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ message: "Hi" })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ message: "x".repeat(501) })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ contributorType: "celebrity" })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ authorName: "x".repeat(81) })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ featured: true })));
    await assertFails(setDoc(doc(collection(db, "encouragement")), note({ createdAt: new Date(2020, 1, 1) })));
  });
  it("the public sees only published notes", async () => {
    await assertSucceeds(getDoc(doc(anon(), "encouragement/n1")));
    await assertFails(getDoc(doc(anon(), "encouragement/n2")));
    await assertFails(getDoc(doc(anon(), "encouragement/n3")));
    await assertSucceeds(getDocs(query(collection(anon(), "encouragement"), where("status", "==", "published"))));
    await assertFails(getDocs(collection(anon(), "encouragement")));
    await assertSucceeds(getDocs(collection(admin(), "encouragement")));
  });
  it("visitors can't edit or delete notes, even published ones", async () => {
    await assertFails(updateDoc(doc(visitor(), "encouragement/n1"), { message: "changed" }));
    await assertFails(updateDoc(doc(visitor(), "encouragement/n2"), { status: "published" }));
    await assertFails(deleteDoc(doc(visitor(), "encouragement/n1")));
  });
  it("admins can approve, reject and archive, but not rewrite a note", async () => {
    await assertSucceeds(updateDoc(doc(admin(), "encouragement/n2"), moderation()));
    await assertSucceeds(updateDoc(doc(admin(), "encouragement/n1"), moderation({ status: "archived", moderationReason: "Contains a full name" })));
    await assertFails(updateDoc(doc(admin(), "encouragement/n2"), { ...moderation(), message: "Edited by admin" }));
    await assertFails(updateDoc(doc(admin(), "encouragement/n2"), moderation({ status: "featured" })));
    await assertFails(updateDoc(doc(admin(), "encouragement/n2"), moderation({ moderatedBy: "someone-else" })));
    await assertFails(updateDoc(doc(user(), "encouragement/n2"), moderation({ moderatedBy: "someone" })));
  });
  it("a visitor can track their note on My submissions, privately", async () => {
    const db = visitor();
    const b = writeBatch(db);
    b.set(doc(db, `encouragement/${NOTE_ID}`), note());
    b.set(doc(db, `encouragement/${NOTE_ID}/private/owner`), { uid: "visitor1", status: "pending" });
    b.set(doc(db, `users/visitor1/submissions/encouragement_${NOTE_ID}`), { kind: "encouragement", targetId: NOTE_ID, title: "Keep going.", createdAt: serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(db, `encouragement/${NOTE_ID}/private/owner`)));
    await assertFails(getDoc(doc(visitor("other"), `encouragement/${NOTE_ID}/private/owner`)));
    await assertFails(getDoc(doc(db, `encouragement/${NOTE_ID}`))); // still pending: the note itself stays private
    await assertSucceeds(updateDoc(doc(admin(), `encouragement/${NOTE_ID}/private/owner`), { status: "published" }));
  });
  it("nobody can claim someone else's existing note", async () => {
    const db = visitor("thief");
    const b = writeBatch(db);
    b.set(doc(db, "encouragement/n2/private/owner"), { uid: "thief", status: "pending" });
    b.set(doc(db, "users/thief/submissions/encouragement_n2"), { kind: "encouragement", targetId: "n2", title: "x", createdAt: serverTimestamp() });
    await assertFails(b.commit());
  });
  it("published notes can be reported; hidden ones can't", async () => {
    const report = (targetPath) => ({ targetPath, reason: "harmful", details: null, status: "open", createdAt: serverTimestamp() });
    await assertSucceeds(setDoc(doc(collection(anon(), "reports")), report("encouragement/n1")));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report("encouragement/n2")));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report("encouragement/n3")));
    await assertFails(setDoc(doc(collection(anon(), "reports")), report("encouragement/n1/private/owner")));
  });
  it("an admin archiving a reported note uses the moderation fields", async () => {
    const db = admin();
    const b = writeBatch(db);
    b.update(doc(db, "encouragement/n1"), { status: "archived", moderationReason: "Reported: contains a phone number", moderatedAt: serverTimestamp(), moderatedBy: "admin1" });
    b.set(doc(collection(db, "moderationLog")), { action: "archive", targetPath: "encouragement/n1", reason: "Reported", adminUid: "admin1", at: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
});

describe("story collections", () => {
  const col = (o = {}) => ({ title: "What I Wish My Teachers Knew", description: "Stories about school.", storyIds: ["published"], order: 3, status: "draft", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o });

  it("the public reads published collections only", async () => {
    await assertSucceeds(getDoc(doc(anon(), "storyCollections/growing-up")));
    await assertFails(getDoc(doc(anon(), "storyCollections/draft-one")));
    await assertSucceeds(getDocs(query(collection(anon(), "storyCollections"), where("status", "==", "published"))));
    await assertFails(getDocs(collection(anon(), "storyCollections")));
    await assertSucceeds(getDocs(collection(admin(), "storyCollections")));
  });
  it("listing a story in a published collection doesn't make it readable", async () => {
    await assertFails(getDoc(doc(anon(), "stories/pending")));
  });
  it("only admins create, edit and delete collections", async () => {
    await assertFails(setDoc(doc(anon(), "storyCollections/teachers"), col()));
    await assertFails(setDoc(doc(visitor(), "storyCollections/teachers"), col()));
    await assertSucceeds(setDoc(doc(admin(), "storyCollections/teachers"), col()));
    await assertSucceeds(updateDoc(doc(admin(), "storyCollections/teachers"), { status: "published", storyIds: ["published", "legacy"], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(visitor(), "storyCollections/growing-up"), { title: "Hijacked", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(visitor(), "storyCollections/growing-up")));
    await assertSucceeds(deleteDoc(doc(admin(), "storyCollections/teachers")));
  });
  it("collections are validated even for admins", async () => {
    const db = admin();
    await assertFails(setDoc(doc(db, "storyCollections/Bad_Slug"), col()));
    await assertFails(setDoc(doc(db, "storyCollections/ok-slug"), col({ title: "" })));
    await assertFails(setDoc(doc(db, "storyCollections/ok-slug"), col({ description: "x".repeat(501) })));
    await assertFails(setDoc(doc(db, "storyCollections/ok-slug"), col({ storyIds: Array.from({ length: 51 }, (_, i) => `s${i}`) })));
    await assertFails(setDoc(doc(db, "storyCollections/ok-slug"), col({ status: "featured" })));
    await assertFails(setDoc(doc(db, "storyCollections/ok-slug"), col({ extra: true })));
    await assertFails(setDoc(doc(db, "storyCollections/ok-slug"), col({ createdAt: new Date(2020, 0, 1) })));
    await assertFails(updateDoc(doc(db, "storyCollections/growing-up"), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "storyCollections/growing-up"), { title: "No timestamp" }));
  });
  it("admins can log creating and deleting a collection", async () => {
    for (const action of ["create", "delete"]) {
      await assertSucceeds(setDoc(doc(collection(admin(), "moderationLog")), { action, targetPath: "storyCollections/growing-up", reason: null, adminUid: "admin1", at: serverTimestamp() }));
    }
    await assertFails(setDoc(doc(collection(admin(), "moderationLog")), { action: "erase", targetPath: "storyCollections/growing-up", reason: null, adminUid: "admin1", at: serverTimestamp() }));
  });
});

describe("awareness initiatives", () => {
  const ini = (o = {}) => ({
    kind: "awareness-day", title: "Awareness day", summary: "A day to raise awareness.", details: "", startDate: "2027-06-19", endDate: null,
    timeNote: "", location: "Online", organiser: "", link: "https://example.org/info", status: "draft", featured: false,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o,
  });

  it("the public reads published initiatives only", async () => {
    await assertSucceeds(getDoc(doc(anon(), "initiatives/pubEvent")));
    await assertFails(getDoc(doc(anon(), "initiatives/draftCampaign")));
    await assertSucceeds(getDocs(query(collection(anon(), "initiatives"), where("status", "==", "published"))));
    await assertSucceeds(getDocs(query(collection(anon(), "initiatives"), where("status", "==", "published"), where("featured", "==", true))));
    await assertFails(getDocs(collection(anon(), "initiatives")));
    await assertSucceeds(getDocs(collection(admin(), "initiatives")));
  });
  it("only admins create, edit and delete initiatives", async () => {
    await assertFails(setDoc(doc(anon(), "initiatives/new1"), ini()));
    await assertFails(setDoc(doc(visitor(), "initiatives/new1"), ini()));
    await assertFails(setDoc(doc(user(), "initiatives/new1"), ini()));
    await assertSucceeds(setDoc(doc(admin(), "initiatives/new1"), ini()));
    await assertSucceeds(updateDoc(doc(admin(), "initiatives/new1"), { status: "published", featured: true, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(visitor(), "initiatives/pubEvent"), { title: "Hijacked", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(user(), "initiatives/pubEvent")));
    await assertSucceeds(deleteDoc(doc(admin(), "initiatives/new1")));
  });
  it("initiatives without dates (e.g. partnerships) are allowed, but every field must be present", async () => {
    await assertSucceeds(setDoc(doc(admin(), "initiatives/partner"), ini({ kind: "partnership", startDate: null, endDate: null, link: "" })));
    // The app always writes every field, so a listing with fields left out is refused.
    const { details, ...missing } = ini({ kind: "education" });
    void details;
    await assertFails(setDoc(doc(admin(), "initiatives/minimal"), missing));
  });
  it("initiatives are validated even for admins", async () => {
    const db = admin();
    const bad = [
      { kind: "fundraiser" }, { title: "" }, { title: "x".repeat(121) }, { summary: "" }, { summary: "x".repeat(301) },
      { details: "x".repeat(3001) }, { timeNote: "x".repeat(81) }, { location: "x".repeat(201) }, { organiser: "x".repeat(121) },
      { link: "http://example.org" }, { link: "javascript:alert(1)" }, { link: "https://exa mple.org" }, { link: "https://" + "a".repeat(500) },
      { startDate: "19/06/2027" }, { startDate: null, endDate: "2027-06-20" }, { endDate: "2027-06-18" }, { endDate: "20270620" },
      { details: null }, { link: null }, { startDate: 20270619 },
      { status: "live" }, { featured: "yes" }, { extra: 1 }, { createdAt: new Date(2020, 0, 1) }, { updatedAt: new Date(2020, 0, 1) },
    ];
    for (const o of bad) await assertFails(setDoc(doc(db, "initiatives/bad"), ini(o)));
    await assertSucceeds(setDoc(doc(db, "initiatives/range"), ini({ startDate: "2027-09-01", endDate: "2027-09-30" })));
    await assertFails(updateDoc(doc(db, "initiatives/pubEvent"), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "initiatives/pubEvent"), { title: "No timestamp" }));
  });
});
