import { contributorTypeOf, type ContributorTypeId } from "@/lib/taxonomy";
import { excerptText } from "@/lib/excerpt";
import { legacyReactionTotal, readReactionCounts, type ReactionCounts } from "@/lib/engagement";

/** Everything the story page shows. Never includes private or moderation-only fields. */
export interface StoryView {
  id: string;
  title: string;
  story: string;
  summary: string | null;
  contributorType: ContributorTypeId;
  topic: string | null;
  topicName: string | null;
  authorName: string;
  authorAge: string | null;
  createdAtMs: number | null;
  reactionCounts: ReactionCounts;
  legacyReactions: number;
  promptText: string | null;
  featured: boolean;
  mediaUrls: string[];
  videoUrl: string | null;
}

/** Firestore Timestamp (browser SDK) or Date (REST) to milliseconds. */
function toMillis(v: unknown): number | null {
  if (v instanceof Date) return v.getTime();
  if (v && typeof (v as { toMillis?: unknown }).toMillis === "function") return (v as { toMillis: () => number }).toMillis();
  return null;
}

/** Builds the page's view of a story from its raw document fields. */
export function toStoryView(
  id: string,
  d: Record<string, unknown>,
  extras: { topicName?: string | null; promptText?: string | null } = {}
): StoryView {
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  const authorAge = str(d.authorAge);
  return {
    id,
    title: str(d.title) || "Untitled",
    story: str(d.story) ?? "",
    summary: str(d.summary),
    contributorType: contributorTypeOf(d as { contributorType?: string | null; category?: string | null }),
    topic: str(d.topic),
    topicName: extras.topicName ?? null,
    authorName: str(d.authorName) || "Anonymous",
    authorAge: authorAge && authorAge !== "Prefer not to say" ? authorAge : null,
    createdAtMs: toMillis(d.createdAt),
    reactionCounts: readReactionCounts(d as { reactionCounts?: Partial<ReactionCounts> | null }),
    legacyReactions: legacyReactionTotal(d as { empathyCount?: number; strengthCount?: number }),
    promptText: extras.promptText ?? null,
    featured: d.featured === true,
    mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls.filter((u): u is string => typeof u === "string") : [],
    videoUrl: str(d.videoUrl),
  };
}

/** A short plain-text description for search results and link previews. */
export function storyDescription(s: StoryView, max = 160): string {
  return excerptText(s.summary || s.story, max);
}
