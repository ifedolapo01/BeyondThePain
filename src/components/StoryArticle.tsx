import type { ReactNode } from "react";
import Link from "next/link";

import CommentSection from "@/components/CommentSection";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";
import ReactionBar from "@/components/ReactionBar";
import ReportButton from "@/components/ReportButton";
import BookmarkButton from "@/components/BookmarkButton";
import RelatedStories from "@/components/RelatedStories";
import { contributorLabel, readingMinutes } from "@/lib/taxonomy";
import { formatDate } from "@/lib/stories";
import type { StoryView } from "@/lib/story-view";

interface Props {
  story: StoryView;
  /**
   * Admin preview of a story that isn't public: shows the text read-only, without
   * reactions, comments, saving, reporting or related stories.
   */
  preview?: boolean;
  /** Shown above the story, e.g. why only admins can see it. */
  notice?: ReactNode;
  /** Published collections this story belongs to. */
  collections?: { slug: string; title: string }[];
}

/**
 * The full story. Rendered on the server for the public page (so the text arrives
 * with the HTML), and in the browser for the admin preview.
 */
export default function StoryArticle({ story, preview = false, notice, collections = [] }: Props) {
  const { id } = story;
  const date = formatDate(story.createdAtMs);
  const paragraphs = story.story
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="px-4">
      <article className="max-w-3xl mx-auto bg-white px-5 py-8 sm:px-10 md:px-14 md:py-12 rounded-3xl border border-gray-100 shadow-sm mt-4">
        <Link href="/stories" className="inline-block text-sm text-gray-700 hover:text-accent transition-colors mb-8 font-medium">
          &larr; All stories
        </Link>

        {notice}

        <header className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {story.featured && (
              <span className="text-xs font-semibold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-full">Featured</span>
            )}
            <span className="text-xs font-semibold text-accent bg-accent/5 px-2.5 py-1 rounded-full">
              {contributorLabel(story.contributorType)}
            </span>
            {story.topic && story.topicName && (
              <Link
                href={`/stories?topic=${encodeURIComponent(story.topic)}`}
                className="text-xs font-medium text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full hover:bg-gray-200"
              >
                {story.topicName}
              </Link>
            )}
          </div>

          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-gray-900 leading-tight mb-4">{story.title}</h1>

          {story.promptText && (
            <p className="text-sm text-gray-700 mb-3">
              Written in response to: <em>&ldquo;{story.promptText}&rdquo;</em>
            </p>
          )}

          {story.summary && <p className="text-lg text-gray-700 leading-relaxed mb-4">{story.summary}</p>}

          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700">
            <span className="font-semibold text-gray-900">
              {story.authorName}
              {story.authorAge ? ` (${story.authorAge})` : ""}
            </span>
            {date && story.createdAtMs && (
              <>
                <span aria-hidden="true">·</span>
                <time dateTime={new Date(story.createdAtMs).toISOString()}>{date}</time>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{readingMinutes(story.story)} min read</span>
          </p>
        </header>

        {!preview && (
          <div className="mb-10 flex flex-wrap items-center gap-3">
            <BookmarkButton kind="story" targetId={id} title={story.title} />
            <Link
              href={`/stories/${id}/experience`}
              className="inline-flex items-center gap-2 bg-gray-900 text-white px-6 py-3 rounded-full font-medium shadow-md hover:bg-gray-800 transition-all active:scale-[0.98]"
            >
              <span aria-hidden="true">✨</span> Experience this story
            </Link>
          </div>
        )}

        {(story.mediaUrls.length > 0 || story.videoUrl) && (
          <div className="mb-10 space-y-6">
            {story.videoUrl && (
              <div className="rounded-2xl overflow-hidden bg-black max-h-[500px]">
                <video src={story.videoUrl} controls preload="metadata" className="w-full h-full object-contain">
                  Your browser can&apos;t play this video.
                </video>
              </div>
            )}
            {story.mediaUrls.length > 0 && (
              <div className={`grid gap-4 ${story.mediaUrls.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                {story.mediaUrls.map((url, i) => (
                  <div key={url} className="rounded-2xl overflow-hidden bg-gray-100 aspect-video">
                    {/* eslint-disable-next-line @next/next/no-img-element -- user uploads on Vercel Blob */}
                    <img src={url} alt={`Photo ${i + 1} shared with “${story.title}”`} loading="lazy" className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="max-w-prose font-serif text-[1.125rem] leading-[1.85] text-gray-800 space-y-6 mb-12">
          {paragraphs.map((p, i) => (
            <p key={i} className="whitespace-pre-line">
              {p}
            </p>
          ))}
        </div>

        {!preview && collections.length > 0 && (
          <nav aria-label="Collections" className="mb-8 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-700">Part of:</span>
            {collections.map((c) => (
              <Link
                key={c.slug}
                href={`/collections/${c.slug}`}
                className="px-3 py-1.5 rounded-full border border-secondary/30 bg-secondary/5 text-secondary-hover font-semibold hover:border-secondary"
              >
                {c.title}
              </Link>
            ))}
          </nav>
        )}

        <MedicalDisclaimer variant="compact" className="mb-4" />

        {!preview && (
          <>
            <div className="mb-4">
              <ReportButton targetPath={`stories/${id}`} what="story" />
            </div>

            <ReactionBar storyId={id} initialCounts={story.reactionCounts} legacyTotal={story.legacyReactions} />

            {/* A quiet offer of support, never a forced upbeat message: some stories don't end happily. */}
            <aside aria-label="Support" className="mt-8 p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-700 leading-relaxed">
              If this stirred up something difficult, you&apos;re not alone. You might find comfort in{" "}
              <Link href="/encouragement" className="font-semibold text-gray-900 underline">
                notes from the community
              </Link>{" "}
              or in{" "}
              <Link href="/resources?category=mental-health" className="font-semibold text-gray-900 underline">
                emotional support resources
              </Link>
              .
            </aside>

            <div id="comments" className="pt-8 scroll-mt-28">
              <CommentSection storyId={id} />
            </div>
          </>
        )}
      </article>

      {!preview && <RelatedStories id={id} topic={story.topic} contributorType={story.contributorType} />}
    </div>
  );
}
