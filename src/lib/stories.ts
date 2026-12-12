import {
  collection,
  limit,
  orderBy,
  query,
  where,
  type DocumentData,
  type QueryDocumentSnapshot
} from "firebase/firestore";
import { getDocsOnline } from "@/lib/firestore-read";
import { db } from "@/lib/firebase";
import { STATUS } from "@/lib/moderation";
import { contributorTypeOf, legacyCategoryFor, readingMinutes, type ContributorTypeId, type Topic } from "@/lib/taxonomy";

/** A published story as the public site uses it (never includes private or moderation fields). */
export interface StorySummary {
  id: string;
  title: string;
  excerpt: string;
  contributorType: ContributorTypeId;
  topic: string | null;
  authorName: string;
  authorAge: string | null;
  createdAtMs: number | null;
  readingMinutes: number;
  /** Current reactions plus earlier Empathy/Strength reactions. */
  reactionTotal: number;
  featured: boolean;
  hasImages: boolean;
  hasVideo: boolean;
}

export function toStorySummary(snap: QueryDocumentSnapshot<DocumentData>): StorySummary {
  return storySummaryFrom(snap.id, snap.data());
}

/** Firestore Timestamp (browser SDK) or Date (server REST reads) to milliseconds. */
function millisOf(v: unknown): number | null {
  if (v instanceof Date) return v.getTime();
  const t = v as { toMillis?: () => number } | null;
  return typeof t?.toMillis === "function" ? t.toMillis() : null;
}

/** Builds a story summary from raw fields, whether read in the browser or on the server. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function storySummaryFrom(id: string, d: Record<string, any>): StorySummary {
  const story = typeof d.story === "string" ? d.story : "";
  return {
    id,
    title: d.title ?? "Untitled",
    excerpt: d.summary || d.snippet || "",
    contributorType: contributorTypeOf(d),
    topic: d.topic ?? null,
    authorName: d.authorName || "Anonymous",
    authorAge: d.authorAge && d.authorAge !== "Prefer not to say" ? d.authorAge : null,
    createdAtMs: millisOf(d.createdAt),
    readingMinutes: readingMinutes(story),
    reactionTotal: (d.reactionTotal || 0) + (d.empathyCount || 0) + (d.strengthCount || 0),
    featured: d.featured === true,
    hasImages: Array.isArray(d.mediaUrls) && d.mediaUrls.length > 0,
    hasVideo: Boolean(d.videoUrl),
  };
}

/**
 * All published stories, newest first.
 *
 * Search, filtering and sorting happen in the browser on this list, so search covers
 * every story rather than just the current page. That is fine at the community's
 * current size; beyond roughly 500 stories, move to server-side pagination.
 */
export async function fetchPublishedStories(): Promise<StorySummary[]> {
  const q = query(collection(db, "stories"), where("status", "==", STATUS.published), orderBy("createdAt", "desc"));
  const snap = await getDocsOnline(q);
  return snap.docs.map(toStorySummary);
}

/** Up to `count` other published stories on the same topic, falling back to the same perspective. */
export async function fetchRelatedStories(
  current: { id: string; topic: string | null; contributorType: ContributorTypeId },
  count = 3
): Promise<StorySummary[]> {
  const published = collection(db, "stories");
  const results = new Map<string, StorySummary>();

  const add = async (field: string, value: string) => {
    if (results.size >= count) return;
    // Equality-only queries: served by single-field indexes, no composite index required.
    const snap = await getDocsOnline(
      query(published, where("status", "==", STATUS.published), where(field, "==", value), limit(count + 1))
    );
    for (const docSnap of snap.docs) {
      if (docSnap.id !== current.id && results.size < count) results.set(docSnap.id, toStorySummary(docSnap));
    }
  };

  if (current.topic) await add("topic", current.topic);
  await add("contributorType", current.contributorType);
  const legacyCategory = legacyCategoryFor(current.contributorType);
  if (legacyCategory) await add("category", legacyCategory); // older stories

  return [...results.values()];
}

export async function fetchTopics({ activeOnly }: { activeOnly: boolean }): Promise<Topic[]> {
  const snap = await getDocsOnline(collection(db, "topics"));
  const topics = snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      name: data.name ?? d.id,
      description: data.description ?? "",
      order: typeof data.order === "number" ? data.order : 999,
      active: data.active !== false,
    } satisfies Topic;
  });
  return topics.filter((t) => !activeOnly || t.active).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function formatDate(ms: number | null): string | null {
  if (!ms) return null;
  // Fixed locale and time zone: the story page is rendered on the server, and the
  // same date must read the same there and in every visitor's browser.
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
