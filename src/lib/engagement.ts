import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { getDocsOnline, getDocOnline } from "@/lib/firestore-read";
import { db } from "@/lib/firebase";
import { STATUS } from "@/lib/moderation";
import { ensureVisitor } from "@/lib/visitor";

// ---------- Reactions ----------

/** Keep in sync with firestore.rules. */
export const REACTIONS = [
  { id: "relate", label: "I Relate", emoji: "🤝" },
  { id: "helped", label: "This Helped Me", emoji: "🌱" },
  { id: "thanks", label: "Thank You for Sharing", emoji: "🙏" },
  { id: "love", label: "Sending Love", emoji: "❤️" },
] as const;

export type ReactionId = (typeof REACTIONS)[number]["id"];
export type ReactionCounts = Record<ReactionId, number>;
export type MyReactions = Partial<Record<ReactionId, boolean>>;

export const EMPTY_COUNTS: ReactionCounts = { relate: 0, helped: 0, thanks: 0, love: 0 };

export function readReactionCounts(data: { reactionCounts?: Partial<ReactionCounts> | null }): ReactionCounts {
  return { ...EMPTY_COUNTS, ...(data.reactionCounts ?? {}) };
}

/** Empathy/Strength reactions given before the current reaction set existed. */
export function legacyReactionTotal(data: { empathyCount?: number; strengthCount?: number }): number {
  return (data.empathyCount || 0) + (data.strengthCount || 0);
}

export async function getMyReactions(storyId: string, uid: string): Promise<MyReactions> {
  const snap = await getDocOnline(doc(db, "stories", storyId, "reactions", uid));
  return snap.exists() ? (snap.data() as MyReactions) : {};
}

/**
 * Turns one reaction on or off. The visitor's reaction record and the story's
 * counters change in one batch; Firestore rules reject any write where they
 * don't match, so a visitor can't count twice.
 */
export async function toggleReaction(storyId: string, reaction: ReactionId, on: boolean): Promise<void> {
  const uid = await ensureVisitor();
  const delta = on ? 1 : -1;
  const batch = writeBatch(db);
  batch.set(doc(db, "stories", storyId, "reactions", uid), { [reaction]: on }, { merge: true });
  batch.update(doc(db, "stories", storyId), {
    [`reactionCounts.${reaction}`]: increment(delta),
    reactionTotal: increment(delta),
  });
  await batch.commit();
}

// ---------- Bookmarks ----------

export type BookmarkKind = "story" | "resource" | "library";

export interface Bookmark {
  id: string;
  kind: BookmarkKind;
  targetId: string;
  title: string;
  createdAtMs: number | null;
}

const bookmarkId = (kind: BookmarkKind, targetId: string) => `${kind}_${targetId}`;

export async function isBookmarked(uid: string, kind: BookmarkKind, targetId: string): Promise<boolean> {
  return (await getDocOnline(doc(db, "users", uid, "bookmarks", bookmarkId(kind, targetId)))).exists();
}

export async function setBookmark(kind: BookmarkKind, targetId: string, title: string, saved: boolean): Promise<void> {
  const uid = await ensureVisitor();
  const ref = doc(db, "users", uid, "bookmarks", bookmarkId(kind, targetId));
  if (saved) {
    await setDoc(ref, { kind, targetId, title: title.slice(0, 200), createdAt: serverTimestamp() });
  } else {
    await deleteDoc(ref);
  }
}

export async function listBookmarks(uid: string): Promise<Bookmark[]> {
  const snap = await getDocsOnline(query(collection(db, "users", uid, "bookmarks"), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      kind: data.kind,
      targetId: data.targetId,
      title: data.title,
      createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : null,
    };
  });
}

// ---------- Writing prompts ----------

export interface Prompt {
  id: string;
  text: string;
  active: boolean;
  order: number;
}

/** Starting set an admin can add with one click. */
export const SUGGESTED_PROMPTS = [
  "What is something you wish people understood about sickle cell?",
  "What has helped you through a difficult experience?",
  "What would you tell someone who has just been diagnosed?",
  "What is one thing your friends or classmates should know?",
  "What has been your biggest achievement?",
  "What has someone done that made you feel supported?",
  "What do you wish you had known earlier?",
  "What does living beyond the pain mean to you?",
];

export async function fetchPrompts({ activeOnly }: { activeOnly: boolean }): Promise<Prompt[]> {
  const snap = await getDocsOnline(collection(db, "prompts"));
  return snap.docs
    .map((d) => {
      const data = d.data();
      return { id: d.id, text: data.text ?? "", active: data.active !== false, order: typeof data.order === "number" ? data.order : 999 };
    })
    .filter((p) => !activeOnly || p.active)
    .sort((a, b) => a.order - b.order);
}

/** One prompt per day, the same for every visitor that day. */
export function promptOfTheDay(prompts: Prompt[], now = new Date()): Prompt | null {
  if (prompts.length === 0) return null;
  const day = Math.floor(now.getTime() / 86400000);
  return prompts[day % prompts.length];
}

// ---------- Featured stories ----------

export async function fetchFeaturedStoryDocs(count: number) {
  const q = query(
    collection(db, "stories"),
    where("status", "==", STATUS.published),
    where("featured", "==", true),
    orderBy("featuredAt", "desc"),
    limit(count)
  );
  return (await getDocsOnline(q)).docs;
}
