import type { Metadata } from "next";
import { notFound } from "next/navigation";

import StoryArticle from "@/components/StoryArticle";
import { getPublicStory } from "@/lib/story-server";
import { getCollectionsForStory } from "@/lib/collections-server";
import { storyDescription } from "@/lib/story-view";
import { SITE } from "@/lib/site";

// Rendered on the server for every request, straight from Firestore: when a
// moderator archives or removes a story, the next view no longer shows it.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const story = await getPublicStory(id);
  if (!story) {
    return { title: `Story not available · ${SITE.name}`, robots: { index: false, follow: true } };
  }

  const title = `${story.title} · ${SITE.name}`;
  const description = storyDescription(story);
  const image = story.mediaUrls[0]
    ? { url: story.mediaUrls[0], alt: `Photo shared with “${story.title}”` }
    : { url: "/logo.png", width: 1024, height: 558, alt: SITE.name };

  return {
    title,
    description,
    alternates: { canonical: `/stories/${id}` },
    openGraph: {
      type: "article",
      title: story.title,
      description,
      url: `/stories/${id}`,
      siteName: SITE.name,
      locale: "en_GB",
      publishedTime: story.createdAtMs ? new Date(story.createdAtMs).toISOString() : undefined,
      images: [image],
    },
    twitter: {
      card: story.mediaUrls[0] ? "summary_large_image" : "summary",
      title: story.title,
      description,
      images: [image.url],
    },
  };
}

export default async function StoryPage({ params }: Props) {
  const { id } = await params;
  const [story, collections] = await Promise.all([getPublicStory(id), getCollectionsForStory(id)]);
  if (!story) notFound();
  return <StoryArticle story={story} collections={collections} />;
}
