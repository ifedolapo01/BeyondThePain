// Curated story collections: admin-chosen groups of published stories around a
// shared experience. Stored in `storyCollections/{slug}`. Limits match firestore.rules.

export const MAX_COLLECTION_STORIES = 50;
export const COLLECTION_TITLE_MAX = 100;
export const COLLECTION_DESCRIPTION_MAX = 500;

export type CollectionStatus = "draft" | "published";

/** A collection as admins edit it. */
export interface StoryCollection {
  slug: string;
  title: string;
  description: string;
  storyIds: string[];
  order: number;
  status: CollectionStatus;
}

/** URL-safe ID from a title, e.g. "What I Wish My Teachers Knew" -> "what-i-wish-my-teachers-knew". */
export function collectionSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

export function isValidCollectionSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}

/**
 * Themes from the project brief, offered to admins as empty drafts. They stay
 * hidden until an admin adds stories and publishes them.
 */
export const SUGGESTED_COLLECTIONS: { title: string; description: string }[] = [
  { title: "Growing Up with Sickle Cell", description: "Childhood and teenage years: school, friendships, family and finding your way." },
  { title: "What I Wish My Teachers Knew", description: "Stories about school life, and what helps students with sickle cell feel understood." },
  { title: "Stories from Parents and Caregivers", description: "What it's like to care for someone living with sickle cell." },
  { title: "Finding Support", description: "How people found help, community and the right people around them." },
  { title: "Life Beyond Hospital Visits", description: "Work, study, relationships, hobbies and everyday life." },
  { title: "Celebrating Personal Achievements", description: "Milestones big and small, and the moments worth celebrating." },
];
