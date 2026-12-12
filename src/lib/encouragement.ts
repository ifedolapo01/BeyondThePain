import { collection, doc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { submitWithTracking } from "@/lib/submissions";
import { STATUS } from "@/lib/moderation";
import type { ContributorTypeId } from "@/lib/taxonomy";

// The encouragement wall: short notes of hope, kindness and lessons learned.
// Pre-moderated like stories and tips. Limits must match firestore.rules.
export const NOTE_MIN = 10;
export const NOTE_MAX = 500;

/** A published note as the wall shows it. Never includes moderation fields. */
export interface EncouragementNote {
  id: string;
  message: string;
  authorName: string;
  contributorType: ContributorTypeId | null;
  createdAtMs: number | null;
}

/** Sends a note for review. Returns whether it's linked to "My submissions" in this browser. */
export async function sendEncouragement(input: { message: string; authorName: string; contributorType: ContributorTypeId | "" }): Promise<boolean> {
  const message = input.message.trim();
  const ref = doc(collection(db, "encouragement"));
  return submitWithTracking(
    "encouragement",
    ref,
    {
      message,
      authorName: input.authorName.trim() || null,
      contributorType: input.contributorType || null,
      status: STATUS.pending,
      consentGiven: true,
      createdAt: serverTimestamp(),
    },
    message.length > 60 ? `${message.slice(0, 59)}…` : message
  );
}
