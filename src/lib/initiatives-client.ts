/**
 * Browser-side reads and admin writes for awareness initiatives.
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
import { getDocsOnline } from "@/lib/firestore-read";
import { auth, db } from "@/lib/firebase";
import { initiativeFrom, type Initiative } from "@/lib/initiatives";

const COLLECTION = "initiatives";

/** Published initiatives an admin chose to highlight, for the homepage. */
export async function fetchHighlightedInitiatives(): Promise<Initiative[]> {
  const snap = await getDocsOnline(query(collection(db, COLLECTION), where("status", "==", "published"), where("featured", "==", true)));
  return snap.docs.map((d) => initiativeFrom(d.id, d.data()));
}

/** Every initiative, drafts included. Admins only. */
export async function fetchAllInitiatives(): Promise<Initiative[]> {
  const snap = await getDocsOnline(collection(db, COLLECTION));
  return snap.docs.map((d) => initiativeFrom(d.id, d.data()));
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

export type InitiativeInput = Omit<Initiative, "id">;

function fields(i: InitiativeInput) {
  const startDate = i.startDate || null;
  return {
    kind: i.kind,
    title: i.title.trim(),
    summary: i.summary.trim(),
    details: i.details.trim(),
    startDate,
    endDate: startDate && i.endDate && i.endDate !== startDate ? i.endDate : null,
    timeNote: i.timeNote.trim(),
    location: i.location.trim(),
    organiser: i.organiser.trim(),
    link: i.link.trim(),
    status: i.status,
    featured: i.featured,
    updatedAt: serverTimestamp(),
  };
}

/** Creates an initiative and returns its ID. */
export async function createInitiative(i: InitiativeInput): Promise<string> {
  const ref = doc(collection(db, COLLECTION));
  const batch = writeBatch(db);
  batch.set(ref, { ...fields(i), createdAt: serverTimestamp() });
  log(batch, "create", ref, null);
  await batch.commit();
  return ref.id;
}

export async function updateInitiative(id: string, i: InitiativeInput, note: string | null = null): Promise<void> {
  const ref = doc(db, COLLECTION, id);
  const batch = writeBatch(db);
  batch.update(ref, fields(i));
  log(batch, "edit", ref, note);
  await batch.commit();
}

/** Quick changes from the list: publish/unpublish and highlight on the homepage or not. */
export async function setInitiativeFlags(i: Initiative, change: Partial<Pick<Initiative, "status" | "featured">>): Promise<void> {
  const ref = doc(db, COLLECTION, i.id);
  const batch = writeBatch(db);
  batch.update(ref, { ...change, updatedAt: serverTimestamp() });
  const reason =
    change.status === "published" ? "Published"
    : change.status === "draft" ? "Unpublished (moved to drafts)"
    : change.featured === true ? "Highlighted on the homepage"
    : "No longer highlighted on the homepage";
  log(batch, "edit", ref, reason);
  await batch.commit();
}

export async function deleteInitiative(i: Initiative): Promise<void> {
  const ref = doc(db, COLLECTION, i.id);
  const batch = writeBatch(db);
  batch.delete(ref);
  log(batch, "delete", ref, `Deleted “${i.title}”`);
  await batch.commit();
}

