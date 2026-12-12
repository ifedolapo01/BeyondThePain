/**
 * Server-only loading for the story page. Import only from server code.
 */
import { cache } from "react";
import { getPublicDocument } from "@/lib/firestore-rest";
import { toStoryView, type StoryView } from "@/lib/story-view";

async function optionalText(collection: string, id: unknown, field: string): Promise<string | null> {
  if (typeof id !== "string" || !id) return null;
  try {
    const d = await getPublicDocument(collection, id);
    return typeof d?.[field] === "string" ? (d[field] as string) : null;
  } catch {
    return null; // labels are optional; the story still shows without them
  }
}

/**
 * A story as an anonymous visitor may see it, or null when it doesn't exist or
 * isn't public. Shared by the page and its metadata within one request.
 */
export const getPublicStory = cache(async (id: string): Promise<StoryView | null> => {
  const d = await getPublicDocument("stories", id);
  if (!d) return null;
  const [topicName, promptText] = await Promise.all([
    optionalText("topics", d.topic, "name"),
    optionalText("prompts", d.promptId, "text"),
  ]);
  return toStoryView(id, d, { topicName, promptText });
});
