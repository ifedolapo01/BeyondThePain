/**
 * Browser-side reads and admin writes for curated story collections.
 * Firestore rules enforce who may do what; this only shapes the requests.
 */
import {
  collection,
  doc,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentReference,
  type WriteBatch
} from "firebase/firestore";
import { getDocsOnline, getDocOnline } from "@/lib/firestore-read";
import { auth, db } from "@/lib/firebase";
import { MAX_COLLECTION_STORIES, type CollectionStatus, type StoryCollection } from "@/lib/collections";

const COLLECTION = "storyCollections";

function fromData(slug: string, d: Record<string, unknown>): StoryCollection {
  return {
    slug,
    title: typeof d.title === "string" ? d.title : "",
    description: typeof d.description === "string" ? d.description : "",
    storyIds: Array.isArray(d.storyIds) ? d.storyIds.filter((s): s is string => typeof s === "string") : [],
    order: typeof d.order === "number" ? d.order : 0,
    status: d.status === "published" ? "published" : "draft",
  };
}

const byOrder = (a: StoryCollection, b: StoryCollection) => a.order - b.order || a.title.localeCompare(b.title);

/** Published collections, for the public stories page. */
export async function fetchPublishedCollections(): Promise<StoryCollection[]> {
  const snap = await getDocsOnline(query(collection(db, COLLECTION), where("status", "==", "published")));
  return snap.docs.map((d) => fromData(d.id, d.data())).sort(byOrder);
}

/** Every collection, drafts included. Admins only. */
export async function fetchAllCollections(): Promise<StoryCollection[]> {
  const snap = await getDocsOnline(collection(db, COLLECTION));
  return snap.docs.map((d) => fromData(d.id, d.data())).sort(byOrder);
}

function log(batch: WriteBatch, action: "create" | "edit" | "delete", target: DocumentReference, reason: string | null) {
  batch.set(doc(collection(db, "moderationLog")), {
    action,
    targetPath: target.path,
    reason,
    adminUid: auth.currentUser?.uid,
    at: serverTimestamp(),
  });
}

function fields(c: Omit<StoryCollection, "slug">) {
  return {
    title: c.title.trim(),
    description: c.description.trim(),
    storyIds: c.storyIds.slice(0, MAX_COLLECTION_STORIES),
    order: Math.round(c.order),
    status: c.status,
    updatedAt: serverTimestamp(),
  };
}

export class CollectionExistsError extends Error {}

/** Creates a collection. Fails with CollectionExistsError if the slug is taken. */
export async function createCollection(c: StoryCollection): Promise<void> {
  const ref = doc(db, COLLECTION, c.slug);
  if ((await getDocOnline(ref)).exists()) throw new CollectionExistsError(c.slug);
  const batch = writeBatch(db);
  batch.set(ref, { ...fields(c), createdAt: serverTimestamp() });
  log(batch, "create", ref, null);
  await batch.commit();
}

/** Saves changes to an existing collection. */
export async function updateCollection(c: StoryCollection, note: string | null = null): Promise<void> {
  const ref = doc(db, COLLECTION, c.slug);
  const batch = writeBatch(db);
  batch.update(ref, fields(c));
  log(batch, "edit", ref, note);
  await batch.commit();
}

export async function setCollectionStatus(slug: string, status: CollectionStatus): Promise<void> {
  const ref = doc(db, COLLECTION, slug);
  const batch = writeBatch(db);
  batch.update(ref, { status, updatedAt: serverTimestamp() });
  log(batch, "edit", ref, status === "published" ? "Published" : "Unpublished (moved to drafts)");
  await batch.commit();
}

/** Saves a new display order: each collection's order becomes its position (1, 2, 3…). */
export async function saveCollectionOrder(ordered: StoryCollection[]): Promise<void> {
  const batch = writeBatch(db);
  let changed = 0;
  ordered.forEach((c, i) => {
    if (c.order !== i + 1) {
      batch.update(doc(db, COLLECTION, c.slug), { order: i + 1, updatedAt: serverTimestamp() });
      changed++;
    }
  });
  if (changed) await batch.commit();
}

/** Deletes a collection. The stories in it are untouched. */
export async function deleteCollection(slug: string, title: string): Promise<void> {
  const ref = doc(db, COLLECTION, slug);
  const batch = writeBatch(db);
  batch.delete(ref);
  log(batch, "delete", ref, `Deleted collection “${title}”`);
  await batch.commit();
}

/** Creates the suggested collections that don't exist yet, as empty drafts. Returns how many were added. */
export async function addSuggestedCollections(
  suggestions: { slug: string; title: string; description: string }[],
  existing: StoryCollection[],
): Promise<number> {
  const taken = new Set(existing.map((c) => c.slug));
  const toAdd = suggestions.filter((s) => !taken.has(s.slug));
  if (!toAdd.length) return 0;
  let order = existing.reduce((m, c) => Math.max(m, c.order), 0);
  const batch = writeBatch(db);
  for (const s of toAdd) {
    const ref = doc(db, COLLECTION, s.slug);
    batch.set(ref, {
      ...fields({ title: s.title, description: s.description, storyIds: [], order: ++order, status: "draft" }),
      createdAt: serverTimestamp(),
    });
    log(batch, "create", ref, "Suggested collection, added as a draft");
  }
  await batch.commit();
  return toAdd.length;
}
