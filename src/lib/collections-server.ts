/**
 * Server-only loading for curated story collections. Import only from server code.
 *
 * Firestore rules decide what an anonymous reader sees: draft collections and
 * stories that aren't published are refused, so they never show here.
 */
import { cache } from "react";
import { getPublicDocument, listPublishedCollections } from "@/lib/firestore-rest";
import { storySummaryFrom, type StorySummary } from "@/lib/stories";
import { isValidCollectionSlug, MAX_COLLECTION_STORIES } from "@/lib/collections";

export interface PublicCollection {
  slug: string;
  title: string;
  description: string;
  storyIds: string[];
  order: number;
}

function toPublicCollection(slug: string, f: Record<string, unknown>): PublicCollection {
  return {
    slug,
    title: typeof f.title === "string" ? f.title : "Untitled collection",
    description: typeof f.description === "string" ? f.description : "",
    storyIds: Array.isArray(f.storyIds)
      ? f.storyIds.filter((s): s is string => typeof s === "string").slice(0, MAX_COLLECTION_STORIES)
      : [],
    order: typeof f.order === "number" ? f.order : 0,
  };
}

/** Published collections in the order admins chose (cached for a minute). */
export const getPublishedCollections = cache(async (): Promise<PublicCollection[]> => {
  const rows = await listPublishedCollections();
  return rows
    .map(({ id, fields }) => toPublicCollection(id, fields))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
});

/**
 * The published stories in a collection, in the collection's order. Stories that
 * have since been archived or removed are skipped. `revalidateSeconds` lets
 * overview pages reuse recent reads; the collection page itself reads fresh.
 */
export async function getCollectionStories(
  storyIds: string[],
  opts: { revalidateSeconds?: number } = {},
): Promise<StorySummary[]> {
  const unique = [...new Set(storyIds)].slice(0, MAX_COLLECTION_STORIES);
  const docs = await Promise.all(unique.map((id) => getPublicDocument("stories", id, opts)));
  return docs.flatMap((d, i) => (d && d.status === "published" ? [storySummaryFrom(unique[i], d)] : []));
}

/** One published collection with its visible stories, or null when it isn't public or has none. */
export const getCollectionPage = cache(
  async (slug: string): Promise<{ collection: PublicCollection; stories: StorySummary[] } | null> => {
    if (!isValidCollectionSlug(slug)) return null;
    const d = await getPublicDocument("storyCollections", slug);
    if (!d || d.status !== "published") return null;
    const collection = toPublicCollection(slug, d);
    const stories = await getCollectionStories(collection.storyIds);
    return stories.length ? { collection, stories } : null;
  },
);

/** Published collections that include a given story, for "Part of" links on the story page. */
export async function getCollectionsForStory(storyId: string): Promise<{ slug: string; title: string }[]> {
  try {
    const all = await getPublishedCollections();
    return all.filter((c) => c.storyIds.includes(storyId)).map(({ slug, title }) => ({ slug, title }));
  } catch {
    return []; // optional links; the story still shows without them
  }
}
