import {
  collection,
  deleteDoc,
  doc,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type WriteBatch
} from "firebase/firestore";
import { getDocsOnline, getDocOnline } from "@/lib/firestore-read";
import { db } from "@/lib/firebase";
import { ensureVisitor } from "@/lib/visitor";

// "My submissions": each submission can carry a private owner record
// (<submission>/private/owner: { uid, status }) plus an entry in the visitor's own
// list (users/{uid}/submissions). Only that visitor and admins can read either.
// The submission itself stays private until it's published, so moderators' notes
// are never exposed.

export type SubmissionKind = "story" | "tip" | "suggestion" | "encouragement";

const COLLECTION: Record<SubmissionKind, string> = {
  story: "stories",
  tip: "resources",
  suggestion: "resourceSuggestions",
  encouragement: "encouragement",
};

/**
 * Returns the visitor's uid for tracking, or null if anonymous sign-in isn't
 * available. Tracking is a convenience: a submission never fails because of it.
 */
export async function visitorForTracking(): Promise<string | null> {
  try {
    return await ensureVisitor();
  } catch {
    return null;
  }
}

/** Adds the owner record and list entry to the batch that creates the submission. */
export function trackSubmission(batch: WriteBatch, uid: string, kind: SubmissionKind, target: DocumentReference, title: string) {
  batch.set(doc(target, "private", "owner"), { uid, status: "pending" });
  batch.set(doc(db, "users", uid, "submissions", `${kind}_${target.id}`), {
    kind,
    targetId: target.id,
    title: title.slice(0, 200),
    createdAt: serverTimestamp(),
  });
}

/**
 * Creates a submission, linked to this visitor when possible. Returns whether it
 * was linked (and so will appear on "My submissions"). If linking is rejected,
 * for example before the matching rules are deployed, the submission is sent on
 * its own: tracking must never stop someone from sharing.
 */
export async function submitWithTracking(kind: SubmissionKind, ref: DocumentReference, data: DocumentData, title: string): Promise<boolean> {
  const uid = await visitorForTracking();
  if (uid) {
    const batch = writeBatch(db);
    batch.set(ref, data);
    trackSubmission(batch, uid, kind, ref, title);
    try {
      await batch.commit();
      return true;
    } catch (error) {
      console.warn("Couldn't link the submission to this browser; sending it on its own.", error);
    }
  }
  await setDoc(ref, data);
  return false;
}

/**
 * For admins: keeps the sender's private status in step with a moderation decision.
 * Adds the update to the batch only when the submission has an owner record.
 */
export async function syncOwnerStatus(batch: WriteBatch, target: DocumentReference, status: string) {
  const ownerRef = doc(target, "private", "owner");
  const snap = await getDocOnline(ownerRef).catch(() => null);
  if (snap?.exists()) batch.update(ownerRef, { status });
}

export interface MySubmission {
  id: string;
  kind: SubmissionKind;
  targetId: string;
  title: string;
  createdAtMs: number | null;
  status: string | null; // null when the status couldn't be read
}

export async function listMySubmissions(uid: string): Promise<MySubmission[]> {
  const snap = await getDocsOnline(query(collection(db, "users", uid, "submissions"), orderBy("createdAt", "desc")));
  return Promise.all(
    snap.docs.map(async (d) => {
      const data = d.data();
      const kind = data.kind as SubmissionKind;
      let status: string | null = null;
      try {
        const owner = await getDocOnline(doc(db, COLLECTION[kind], data.targetId, "private", "owner"));
        status = owner.exists() ? (owner.data().status as string) : null;
      } catch {
        status = null;
      }
      return {
        id: d.id,
        kind,
        targetId: data.targetId,
        title: data.title,
        createdAtMs: data.createdAt?.toMillis?.() ?? null,
        status,
      };
    })
  );
}

/** Removes the entry from the visitor's list. The submission itself is unaffected. */
export async function forgetSubmission(uid: string, id: string) {
  await deleteDoc(doc(db, "users", uid, "submissions", id));
}

export const KIND_LABEL: Record<SubmissionKind, string> = {
  story: "Story",
  tip: "Community tip",
  suggestion: "Resource suggestion",
  encouragement: "Note of encouragement",
};

/** Plain-language status, and where (if anywhere) the item can be seen. */
export function describeStatus(kind: SubmissionKind, status: string | null, targetId: string): { label: string; tone: "wait" | "good" | "neutral"; href?: string } {
  switch (status) {
    case "pending":
      return { label: "Waiting for review", tone: "wait" };
    case "published":
      return {
        label: "Published",
        tone: "good",
        href:
          kind === "story"
            ? `/stories/${targetId}`
            : kind === "tip"
              ? `/resources?view=tips#${targetId}`
              : kind === "encouragement"
                ? `/encouragement#note-${targetId}`
                : undefined,
      };
    case "accepted":
      return { label: "Added to the library", tone: "good" };
    case "rejected":
      return { label: "Not published", tone: "neutral" };
    case "declined":
      return { label: "Not added", tone: "neutral" };
    case "archived":
      return { label: "No longer shown", tone: "neutral" };
    default:
      return { label: "Status unavailable", tone: "neutral" };
  }
}
